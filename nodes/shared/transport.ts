import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	ISupplyDataFunctions,
} from 'n8n-workflow';

export const OPENLUX_CREDENTIAL_TYPE = 'openLuxApi';

export const DEFAULT_BASE_URL = 'https://api.openlux.ai/v1';

/**
 * `model_type` values of /v1/models entries that are not text chat models.
 * The API returns these labels as-is (some are localized): image, audio/video,
 * retrieval (embeddings) and rerank.
 */
const NON_CHAT_MODEL_TYPES = new Set([
	'图像',
	'音视频',
	'检索',
	'rerank',
	'image',
	'images',
	'video',
	'audio',
	'embedding',
	'embeddings',
]);

export interface OpenLuxModel extends IDataObject {
	id: string;
	object?: string;
	owned_by?: string;
	supported_endpoint_types?: string[];
	model_type?: string;
	description?: string;
	tags?: string;
}

type OpenLuxContext = IExecuteFunctions | ILoadOptionsFunctions | ISupplyDataFunctions;

export function normalizeBaseUrl(url: unknown): string {
	const value = typeof url === 'string' && url.trim() !== '' ? url.trim() : DEFAULT_BASE_URL;
	return value.replace(/\/+$/, '');
}

export async function getBaseUrl(this: OpenLuxContext): Promise<string> {
	const credentials = await this.getCredentials(OPENLUX_CREDENTIAL_TYPE);
	return normalizeBaseUrl(credentials.url);
}

export async function openLuxApiRequest(
	this: IExecuteFunctions | ILoadOptionsFunctions,
	method: IHttpRequestMethods,
	endpoint: string,
	body?: IDataObject,
): Promise<IDataObject> {
	const baseUrl = await getBaseUrl.call(this);
	const options: IHttpRequestOptions = {
		method,
		url: `${baseUrl}${endpoint}`,
		json: true,
	};
	if (body !== undefined) {
		options.body = body;
	}
	return (await this.helpers.httpRequestWithAuthentication.call(
		this,
		OPENLUX_CREDENTIAL_TYPE,
		options,
	)) as IDataObject;
}

export function isOpenAiChatModel(model: OpenLuxModel): boolean {
	const endpointTypes = Array.isArray(model.supported_endpoint_types)
		? model.supported_endpoint_types
		: [];
	if (!endpointTypes.includes('openai')) {
		return false;
	}
	const modelType = (model.model_type ?? '').trim().toLowerCase();
	return !NON_CHAT_MODEL_TYPES.has(modelType);
}

export async function listModels(
	this: IExecuteFunctions | ILoadOptionsFunctions,
): Promise<OpenLuxModel[]> {
	const response = await openLuxApiRequest.call(this, 'GET', '/models');
	const data = response.data;
	return Array.isArray(data) ? (data as OpenLuxModel[]) : [];
}

export async function getChatModelOptions(
	this: ILoadOptionsFunctions,
): Promise<INodePropertyOptions[]> {
	const models = await listModels.call(this);
	return models
		.filter((model) => typeof model.id === 'string' && isOpenAiChatModel(model))
		.map((model) => ({ name: model.id, value: model.id }))
		.sort((a, b) => a.name.localeCompare(b.name));
}
