# n8n-nodes-openlux

This is an n8n community node package. It lets you use [OpenLux](#credentials) models in your n8n workflows.

OpenLux is an AI model gateway: one API key and one OpenAI-compatible API give you access to hundreds of chat models from OpenAI, Anthropic, Google, DeepSeek, Qwen, Kimi, GLM, MiniMax and other providers.

The package contains two nodes:

- **OpenLux**: send chat messages to a model and list the models available to your key.
- **OpenLux Chat Model**: a chat model sub-node that you connect to the **AI Agent**, **Basic LLM Chain** and other AI root nodes. It supports tool calling.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/n8n-community-license/) workflow automation platform.

[Installation](#installation)
[Operations](#operations)
[Credentials](#credentials)
[Compatibility](#compatibility)
[Usage](#usage)
[Resources](#resources)
[Version history](#version-history)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation.

In short: in n8n, open **Settings > Community Nodes**, select **Install**, enter `n8n-nodes-openlux` and confirm.

## Operations

### OpenLux

| Resource | Operation | Description |
| --- | --- | --- |
| Chat | Message a Model | Create a chat completion (`POST /chat/completions`). Add system, user and assistant messages, then pick a model. |
| Model | Get Many | List the models your API key can use (`GET /models`), with optional filters for chat models and API format. |

**Message a Model** options: maximum number of tokens, sampling temperature, top P, frequency penalty, presence penalty, stop sequences, response format (text or JSON object) and reasoning effort (reasoning models only).

With **Simplify Output** on (the default) the node returns the reply text, the model, the finish reason and the token usage. Turn it off to get the raw API response.

The node can also be used as a tool by the AI Agent.

### OpenLux Chat Model

A chat model for the AI Agent and other AI root nodes. Options: maximum number of tokens, sampling temperature, top P, frequency penalty, presence penalty, reasoning effort, timeout and max retries.

In both nodes the **Model** list is loaded from your account. It only shows text chat models that support the OpenAI chat completions format. You can also type a model ID or use an expression.

## Credentials

You need an OpenLux account and an API key.

1. [Sign up for OpenLux](https://www.openlux.ai/?channel=c_va3tq8jg&utm_source=n8n) and add credit to your account.
2. In the OpenLux console, open **API Keys** and create a key.
3. In n8n, create a new **OpenLux API** credential and paste the key into **API Key**.
4. Leave **Base URL** as `https://api.openlux.ai/v1` unless you were given a dedicated endpoint.

n8n checks the credential by calling `GET /models` with your key.

## Compatibility

- Requires n8n 2.16.0 or later (the **OpenLux Chat Model** node uses the n8n AI node SDK, which ships with n8n from 2.16.0).
- Tested with n8n 2.50.20.
- The package has no runtime dependencies.

## Usage

### Chat with a model

1. Add the **OpenLux** node and select your credential.
2. Keep **Resource** on **Chat** and **Operation** on **Message a Model**.
3. Pick a model, for example `gpt-4.1-mini`.
4. Add a **User** message. Use an expression such as `{{ $json.text }}` to send data from earlier nodes.

The reply is in the `content` field of the output.

### Use OpenLux with the AI Agent

1. Add an **AI Agent** node.
2. Click **+** under **Chat Model** and pick **OpenLux Chat Model**.
3. Select your credential and a model.
4. Connect tools and memory to the agent as usual.

### Example workflow

[`examples/openlux-chat-and-agent.json`](examples/openlux-chat-and-agent.json) shows both nodes: a chat completion and an AI Agent that uses the OpenLux Chat Model with a Calculator tool. Import it in n8n with **Import from File**, then select your OpenLux credential in the two OpenLux nodes.

### Reasoning effort

Only reasoning models accept **Reasoning Effort**. Older models such as `gpt-4o`, `gpt-4.1` and `gpt-3.5` reject it, so don't set it for those models.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- The OpenLux API is OpenAI-compatible: it follows the [OpenAI chat completions format](https://platform.openai.com/docs/api-reference/chat).

## Version history

### 0.1.0

First release:

- OpenLux node with **Chat > Message a Model** and **Model > Get Many**.
- OpenLux Chat Model sub-node for the AI Agent and other AI nodes.
- OpenLux API credential with a connection test.
