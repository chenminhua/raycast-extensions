import {
  Action,
  ActionPanel,
  Clipboard,
  Detail,
  Form,
  getPreferenceValues,
  getSelectedText,
  Icon,
  showToast,
  Toast,
} from "@raycast/api";
import { useCallback, useEffect, useMemo, useState } from "react";

type TransformMode = "translate" | "improve";

type Preferences = {
  provider: "azure-openai" | "openai-compatible" | "custom-url";
  baseUrl: string;
  apiKey: string;
  model: string;
  apiVersion: string;
  temperature: string;
  targetLanguage?: string;
};

type ChatMessage = {
  role: "system" | "user";
  content: string;
};

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    message?: string;
  };
};

type TransformState = {
  input: string;
  output: string;
  isLoading: boolean;
  error: string | null;
  usedFallback: boolean;
};

const preferences = getPreferenceValues<Preferences>();

function normalizeBaseUrl(value: string) {
  return value.trim().replace(/\/+$/, "");
}

function parseTemperature(value: string) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0.2;
  return Math.min(2, Math.max(0, parsed));
}

function getEndpoint() {
  const baseUrl = normalizeBaseUrl(preferences.baseUrl);

  if (preferences.provider === "azure-openai") {
    const deployment = encodeURIComponent(preferences.model.trim());
    const apiVersion = encodeURIComponent(preferences.apiVersion.trim());
    return `${baseUrl}/openai/deployments/${deployment}/chat/completions?api-version=${apiVersion}`;
  }

  if (preferences.provider === "custom-url") {
    return preferences.baseUrl.trim();
  }

  return `${baseUrl}/chat/completions`;
}

function getHeaders() {
  const common = {
    "Content-Type": "application/json",
  };

  if (preferences.provider === "azure-openai") {
    return {
      ...common,
      "api-key": preferences.apiKey,
    };
  }

  return {
    ...common,
    Authorization: `Bearer ${preferences.apiKey}`,
  };
}

function getPrompt(mode: TransformMode, text: string): ChatMessage[] {
  if (mode === "translate") {
    const targetLanguage = preferences.targetLanguage?.trim() || "Simplified Chinese";
    return [
      {
        role: "system",
        content: [
          "You are a precise professional translator.",
          `Translate the user's text into ${targetLanguage}.`,
          "Preserve meaning, formatting, line breaks, punctuation style, markdown, and code blocks.",
          "Return only the translated text.",
        ].join(" "),
      },
      {
        role: "user",
        content: text,
      },
    ];
  }

  return [
    {
      role: "system",
      content: [
        "You are a senior editor.",
        "Improve the user's writing for clarity, grammar, tone, and concision without changing the meaning.",
        "Preserve the original language, formatting, line breaks, markdown, and code blocks.",
        "Return only the improved text.",
      ].join(" "),
    },
    {
      role: "user",
      content: text,
    },
  ];
}

async function readInputText() {
  try {
    const selectedText = await getSelectedText();
    if (selectedText.trim()) {
      return { text: selectedText, usedFallback: false };
    }
  } catch {
    // Raycast cannot always read selected text from every app, so the clipboard is the practical fallback.
  }

  const clipboardText = await Clipboard.readText();
  return { text: clipboardText ?? "", usedFallback: true };
}

async function transformText(mode: TransformMode, text: string) {
  const body: Record<string, unknown> = {
    messages: getPrompt(mode, text),
    temperature: parseTemperature(preferences.temperature),
  };

  if (preferences.provider !== "azure-openai") {
    body.model = preferences.model.trim();
  }

  const response = await fetch(getEndpoint(), {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(body),
  });

  const json = (await response.json()) as ChatCompletionResponse;
  if (!response.ok) {
    throw new Error(json.error?.message ?? `LLM request failed with HTTP ${response.status}`);
  }

  const output = json.choices?.[0]?.message?.content?.trim();
  if (!output) {
    throw new Error("LLM returned an empty response");
  }

  return output;
}

function getTitle(mode: TransformMode) {
  return mode === "translate" ? "Translate Selection" : "Improve Writing";
}

function getLoadingText(mode: TransformMode) {
  return mode === "translate" ? "Translating selected text..." : "Improving selected text...";
}

function buildMarkdown(state: TransformState, mode: TransformMode) {
  if (state.isLoading) {
    return `# ${getTitle(mode)}\n\n${getLoadingText(mode)}`;
  }

  if (state.error) {
    return `# ${getTitle(mode)}\n\n## Error\n\n${state.error}\n\n## Input\n\n${state.input || "_No input text found._"}`;
  }

  return [
    `# ${getTitle(mode)}`,
    state.usedFallback ? "> Used clipboard text because selected text was unavailable." : "",
    "## Result",
    state.output,
    "## Original",
    state.input,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function ManualInputForm({ mode, onSubmit }: { mode: TransformMode; onSubmit: (text: string) => void }) {
  const [text, setText] = useState("");

  return (
    <Form
      navigationTitle={getTitle(mode)}
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title={mode === "translate" ? "Translate" : "Improve Writing"}
            icon={Icon.Wand}
            onSubmit={() => onSubmit(text)}
          />
        </ActionPanel>
      }
    >
      <Form.TextArea id="text" title="Text" value={text} onChange={setText} autoFocus />
    </Form>
  );
}

export function TextTransformCommand({ mode }: { mode: TransformMode }) {
  const [state, setState] = useState<TransformState>({
    input: "",
    output: "",
    isLoading: true,
    error: null,
    usedFallback: false,
  });
  const [showManualInput, setShowManualInput] = useState(false);

  const runTransform = useCallback(
    async (manualText?: string) => {
      setShowManualInput(false);
      setState((current) => ({
        ...current,
        input: manualText ?? current.input,
        output: "",
        isLoading: true,
        error: null,
        usedFallback: false,
      }));

      try {
        const source = manualText === undefined ? await readInputText() : { text: manualText, usedFallback: false };
        const input = source.text.trim();
        if (!input) {
          setShowManualInput(true);
          throw new Error("No selected text or clipboard text found");
        }

        const output = await transformText(mode, input);
        setState({
          input,
          output,
          isLoading: false,
          error: null,
          usedFallback: source.usedFallback,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        setState((current) => ({
          ...current,
          isLoading: false,
          error: message,
        }));
        await showToast({ style: Toast.Style.Failure, title: getTitle(mode), message });
      }
    },
    [mode],
  );

  useEffect(() => {
    void runTransform();
  }, [runTransform]);

  const markdown = useMemo(() => buildMarkdown(state, mode), [mode, state]);

  if (showManualInput) {
    return <ManualInputForm mode={mode} onSubmit={(text) => void runTransform(text)} />;
  }

  return (
    <Detail
      isLoading={state.isLoading}
      navigationTitle={getTitle(mode)}
      markdown={markdown}
      actions={
        <ActionPanel>
          {state.output ? (
            <>
              <Action.CopyToClipboard title="Copy Result" content={state.output} />
              <Action title="Paste Result" icon={Icon.Clipboard} onAction={() => void Clipboard.paste(state.output)} />
              <Action
                title="Replace Clipboard with Result"
                icon={Icon.Clipboard}
                onAction={() => void Clipboard.copy(state.output)}
              />
            </>
          ) : null}
          <Action title="Retry" icon={Icon.ArrowClockwise} onAction={() => void runTransform()} />
          <Action title="Enter Text Manually" icon={Icon.Text} onAction={() => setShowManualInput(true)} />
        </ActionPanel>
      }
    />
  );
}
