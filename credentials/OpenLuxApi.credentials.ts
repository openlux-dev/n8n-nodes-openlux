import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
	Icon,
} from 'n8n-workflow';

export class OpenLuxApi implements ICredentialType {
	name = 'openLuxApi';

	displayName = 'OpenLux API';

	documentationUrl = 'https://github.com/openlux-dev/n8n-nodes-openlux#credentials';

	icon: Icon = { light: 'file:../icons/openlux.svg', dark: 'file:../icons/openlux.dark.svg' };

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description: 'Your OpenLux API key. Create one in the OpenLux console under API Keys.',
		},
		{
			displayName: 'Base URL',
			name: 'url',
			type: 'string',
			required: true,
			default: 'https://api.openlux.ai/v1',
			description:
				'OpenAI-compatible base URL of the OpenLux API. Only change this if you use a dedicated OpenLux endpoint.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.url}}',
			url: '/models',
			method: 'GET',
		},
	};
}
