import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import {
	OPENLUX_CREDENTIAL_TYPE,
	getChatModelOptions,
	isOpenAiChatModel,
	listModels,
	openLuxApiRequest,
} from '../shared/transport';

interface ChatMessage {
	role: string;
	content: string;
}

interface ChatOptions {
	maxTokens?: number;
	temperature?: number;
	topP?: number;
	frequencyPenalty?: number;
	presencePenalty?: number;
	reasoningEffort?: string;
	responseFormat?: string;
	stop?: string;
}

interface ModelFilters {
	chatModelsOnly?: boolean;
	endpointType?: string;
}

function buildChatBody(model: string, messages: ChatMessage[], options: ChatOptions): IDataObject {
	const body: IDataObject = { model, messages };
	if (options.maxTokens !== undefined && options.maxTokens > 0) body.max_tokens = options.maxTokens;
	if (options.temperature !== undefined) body.temperature = options.temperature;
	if (options.topP !== undefined) body.top_p = options.topP;
	if (options.frequencyPenalty !== undefined) body.frequency_penalty = options.frequencyPenalty;
	if (options.presencePenalty !== undefined) body.presence_penalty = options.presencePenalty;
	if (options.reasoningEffort) body.reasoning_effort = options.reasoningEffort;
	if (options.responseFormat && options.responseFormat !== 'text') {
		body.response_format = { type: options.responseFormat };
	}
	if (options.stop) {
		const stop = options.stop
			.split(',')
			.map((value) => value.trim())
			.filter((value) => value !== '');
		if (stop.length > 0) body.stop = stop;
	}
	return body;
}

function simplifyChatResponse(response: IDataObject): IDataObject {
	const choices = Array.isArray(response.choices) ? (response.choices as IDataObject[]) : [];
	const first = choices[0] ?? {};
	const message = (first.message ?? {}) as IDataObject;
	return {
		content: message.content ?? '',
		role: message.role ?? 'assistant',
		model: response.model,
		finishReason: first.finish_reason,
		usage: response.usage,
		id: response.id,
	};
}

export class OpenLux implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'OpenLux',
		name: 'openLux',
		icon: { light: 'file:../../icons/openlux.svg', dark: 'file:../../icons/openlux.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Send prompts to hundreds of AI models through the OpenLux API',
		defaults: {
			name: 'OpenLux',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: OPENLUX_CREDENTIAL_TYPE,
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Chat', value: 'chat' },
					{ name: 'Model', value: 'model' },
				],
				default: 'chat',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['chat'] } },
				options: [
					{
						name: 'Message a Model',
						value: 'complete',
						description: 'Create a chat completion with an OpenAI-compatible model',
						action: 'Message a model',
					},
				],
				default: 'complete',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['model'] } },
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List the models available to your API key',
						action: 'Get many models',
					},
				],
				default: 'getAll',
			},

			// ----------------------------------
			//         chat: complete
			// ----------------------------------
			{
				displayName: 'Model Name or ID',
				name: 'model',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getChatModels' },
				required: true,
				default: '',
				description:
					'The chat model to use. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				displayOptions: { show: { resource: ['chat'], operation: ['complete'] } },
			},
			{
				displayName: 'Messages',
				name: 'messages',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true, sortable: true },
				required: true,
				placeholder: 'Add Message',
				default: { values: [{ role: 'user', content: '' }] },
				displayOptions: { show: { resource: ['chat'], operation: ['complete'] } },
				options: [
					{
						displayName: 'Message',
						name: 'values',
						values: [
							{
								displayName: 'Role',
								name: 'role',
								type: 'options',
								options: [
									{
										name: 'Assistant',
										value: 'assistant',
										description: 'A previous reply from the model',
									},
									{
										name: 'System',
										value: 'system',
										description: 'Instructions that set the behavior of the model',
									},
									{ name: 'User', value: 'user', description: 'A message from the user' },
								],
								default: 'user',
							},
							{
								displayName: 'Content',
								name: 'content',
								type: 'string',
								typeOptions: { rows: 2 },
								default: '',
								description: 'The text of the message',
							},
						],
					},
				],
			},
			{
				displayName: 'Simplify Output',
				name: 'simplify',
				type: 'boolean',
				default: true,
				description:
					'Whether to return only the reply text, model, finish reason and token usage instead of the raw API response',
				displayOptions: { show: { resource: ['chat'], operation: ['complete'] } },
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { resource: ['chat'], operation: ['complete'] } },
				options: [
					{
						displayName: 'Frequency Penalty',
						name: 'frequencyPenalty',
						type: 'number',
						default: 0,
						typeOptions: { minValue: -2, maxValue: 2, numberPrecision: 1 },
						description:
							'Positive values penalize new tokens based on their frequency in the text so far',
					},
					{
						displayName: 'Maximum Number of Tokens',
						name: 'maxTokens',
						type: 'number',
						default: 1024,
						typeOptions: { minValue: 1 },
						description: 'The maximum number of tokens to generate in the reply',
					},
					{
						displayName: 'Presence Penalty',
						name: 'presencePenalty',
						type: 'number',
						default: 0,
						typeOptions: { minValue: -2, maxValue: 2, numberPrecision: 1 },
						description:
							'Positive values penalize new tokens based on whether they appear in the text so far',
					},
					{
						displayName: 'Reasoning Effort',
						name: 'reasoningEffort',
						type: 'options',
						default: 'medium',
						description:
							'How much the model should think before replying. Only supported by reasoning models; leave unset for other models.',
						options: [
							{ name: 'Extra High', value: 'xhigh' },
							{ name: 'High', value: 'high' },
							{ name: 'Low', value: 'low' },
							{ name: 'Medium', value: 'medium' },
							{ name: 'None', value: 'none' },
						],
					},
					{
						displayName: 'Response Format',
						name: 'responseFormat',
						type: 'options',
						default: 'text',
						description: 'The format of the reply',
						options: [
							{ name: 'Text', value: 'text' },
							{
								name: 'JSON Object',
								value: 'json_object',
								description: 'Ask the model to reply with a valid JSON object',
							},
						],
					},
					{
						displayName: 'Sampling Temperature',
						name: 'temperature',
						type: 'number',
						default: 0.7,
						typeOptions: { minValue: 0, maxValue: 2, numberPrecision: 1 },
						description:
							'Controls randomness. Lower values make replies more focused and deterministic.',
					},
					{
						displayName: 'Stop Sequences',
						name: 'stop',
						type: 'string',
						default: '',
						description: 'Comma-separated sequences where the model stops generating further text',
					},
					{
						displayName: 'Top P',
						name: 'topP',
						type: 'number',
						default: 1,
						typeOptions: { minValue: 0, maxValue: 1, numberPrecision: 2 },
						description:
							'Nucleus sampling: only consider tokens within this cumulative probability',
					},
				],
			},

			// ----------------------------------
			//         model: getAll
			// ----------------------------------
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				default: false,
				description: 'Whether to return all results or only up to a given limit',
				displayOptions: { show: { resource: ['model'], operation: ['getAll'] } },
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				default: 50,
				typeOptions: { minValue: 1 },
				description: 'Max number of results to return',
				displayOptions: {
					show: { resource: ['model'], operation: ['getAll'], returnAll: [false] },
				},
			},
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: { show: { resource: ['model'], operation: ['getAll'] } },
				options: [
					{
						displayName: 'Chat Models Only',
						name: 'chatModelsOnly',
						type: 'boolean',
						default: true,
						description:
							'Whether to return only text chat models that support the OpenAI chat completions format',
					},
					{
						displayName: 'Endpoint Type',
						name: 'endpointType',
						type: 'options',
						default: 'openai',
						description: 'Return only models that support this API format',
						options: [
							{ name: 'Anthropic Messages', value: 'anthropic' },
							{ name: 'Gemini', value: 'gemini' },
							{ name: 'OpenAI Chat Completions', value: 'openai' },
							{ name: 'OpenAI Responses', value: 'openai-response' },
						],
					},
				],
			},
		],
	};

	methods = {
		loadOptions: {
			async getChatModels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return await getChatModelOptions.call(this);
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;

				if (resource === 'chat' && operation === 'complete') {
					const model = this.getNodeParameter('model', i) as string;
					const messagesParam = this.getNodeParameter('messages.values', i, []) as ChatMessage[];
					const simplify = this.getNodeParameter('simplify', i, true) as boolean;
					const options = this.getNodeParameter('options', i, {}) as ChatOptions;

					const messages = messagesParam
						.filter((message) => typeof message.content === 'string' && message.content !== '')
						.map((message) => ({ role: message.role, content: message.content }));
					if (!model) {
						throw new NodeOperationError(this.getNode(), 'Select a model', { itemIndex: i });
					}
					if (messages.length === 0) {
						throw new NodeOperationError(this.getNode(), 'Add at least one message with content', {
							itemIndex: i,
						});
					}

					const response = await openLuxApiRequest.call(
						this,
						'POST',
						'/chat/completions',
						buildChatBody(model, messages, options),
					);
					returnData.push({
						json: simplify ? simplifyChatResponse(response) : response,
						pairedItem: { item: i },
					});
					continue;
				}

				if (resource === 'model' && operation === 'getAll') {
					const returnAll = this.getNodeParameter('returnAll', i) as boolean;
					const filters = this.getNodeParameter('filters', i, {}) as ModelFilters;
					let models = await listModels.call(this);
					if (filters.chatModelsOnly) {
						models = models.filter((model) => isOpenAiChatModel(model));
					}
					if (filters.endpointType) {
						const endpointType = filters.endpointType;
						models = models.filter(
							(model) =>
								Array.isArray(model.supported_endpoint_types) &&
								model.supported_endpoint_types.includes(endpointType),
						);
					}
					if (!returnAll) {
						const limit = this.getNodeParameter('limit', i) as number;
						models = models.slice(0, limit);
					}
					for (const model of models) {
						returnData.push({ json: model, pairedItem: { item: i } });
					}
					continue;
				}

				throw new NodeOperationError(
					this.getNode(),
					`The operation "${operation}" is not supported for resource "${resource}"`,
					{ itemIndex: i },
				);
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				// Both constructors hand back the original error when it is already wrapped.
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
