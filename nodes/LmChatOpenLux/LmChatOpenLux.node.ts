import type {
	ILoadOptionsFunctions,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	ISupplyDataFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { supplyModel } from '@n8n/ai-node-sdk';

import {
	OPENLUX_CREDENTIAL_TYPE,
	getChatModelOptions,
	normalizeBaseUrl,
} from '../shared/transport';

type ReasoningEffort = 'none' | 'low' | 'medium' | 'high';

interface ModelOptions {
	maxTokens?: number;
	temperature?: number;
	topP?: number;
	frequencyPenalty?: number;
	presencePenalty?: number;
	reasoningEffort?: ReasoningEffort;
	timeout?: number;
	maxRetries?: number;
}

export class LmChatOpenLux implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'OpenLux Chat Model',
		name: 'lmChatOpenLux',
		icon: { light: 'file:../../icons/openlux.svg', dark: 'file:../../icons/openlux.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{$parameter["model"]}}',
		description: 'Use OpenLux chat models in AI Agent and other AI nodes',
		defaults: {
			name: 'OpenLux Chat Model',
		},
		codex: {
			categories: ['AI'],
			subcategories: {
				AI: ['Language Models', 'Root Nodes'],
				'Language Models': ['Chat Models (Recommended)'],
			},
			resources: {
				primaryDocumentation: [
					{ url: 'https://github.com/openlux-dev/n8n-nodes-openlux#openlux-chat-model' },
				],
			},
		},
		inputs: [],
		outputs: [NodeConnectionTypes.AiLanguageModel],
		outputNames: ['Model'],
		credentials: [
			{
				name: OPENLUX_CREDENTIAL_TYPE,
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Model Name or ID',
				name: 'model',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getChatModels' },
				required: true,
				default: '',
				description:
					'The chat model to use. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				description: 'Additional options to add',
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
						displayName: 'Max Retries',
						name: 'maxRetries',
						type: 'number',
						default: 2,
						typeOptions: { minValue: 0 },
						description: 'Maximum number of retries for a failed request',
					},
					{
						displayName: 'Maximum Number of Tokens',
						name: 'maxTokens',
						type: 'number',
						default: 1024,
						typeOptions: { minValue: 1 },
						description: 'The maximum number of tokens to generate in each reply',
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
							{ name: 'High', value: 'high' },
							{ name: 'Low', value: 'low' },
							{ name: 'Medium', value: 'medium' },
							{ name: 'None', value: 'none' },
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
						displayName: 'Timeout',
						name: 'timeout',
						type: 'number',
						default: 60000,
						typeOptions: { minValue: 1000 },
						description: 'Maximum time a request may take, in milliseconds',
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
		],
	};

	methods = {
		loadOptions: {
			async getChatModels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return await getChatModelOptions.call(this);
			},
		},
	};

	async supplyData(this: ISupplyDataFunctions, itemIndex: number) {
		const credentials = await this.getCredentials(OPENLUX_CREDENTIAL_TYPE);
		const model = this.getNodeParameter('model', itemIndex) as string;
		const options = this.getNodeParameter('options', itemIndex, {}) as ModelOptions;

		if (!model) {
			throw new NodeOperationError(this.getNode(), 'Select a model', { itemIndex });
		}

		return supplyModel(this, {
			type: 'openai',
			baseUrl: normalizeBaseUrl(credentials.url),
			apiKey: credentials.apiKey as string,
			model,
			maxTokens: options.maxTokens,
			temperature: options.temperature,
			topP: options.topP,
			frequencyPenalty: options.frequencyPenalty,
			presencePenalty: options.presencePenalty,
			reasoning: options.reasoningEffort ? { effort: options.reasoningEffort } : undefined,
			timeout: options.timeout,
			maxRetries: options.maxRetries,
		});
	}
}
