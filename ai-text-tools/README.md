# AI Text Tools

Translate or improve text selected in any macOS app using Azure OpenAI, an OpenAI-compatible base URL, or a custom chat completions URI.

## Setup

Configure the extension preferences:

- `Provider`: use `Azure OpenAI` for Azure deployments.
- `LLM URI`: Azure resource endpoint, for example `https://example.openai.azure.com`.
- `API Key`: Azure OpenAI API key.
- `Model / Deployment Name`: Azure deployment name.
- `Azure API Version`: chat completions API version.

## Usage

Select text in any macOS app, open Raycast, then run either command:

- `Translate Selection`
- `Improve Writing`

If Raycast cannot read the selected text, copy the text first and run the command. The command falls back to the clipboard.
