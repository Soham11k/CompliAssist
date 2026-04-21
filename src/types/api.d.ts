/**
 * Typed shapes for authenticated API JSON (subset used by the client).
 */

export interface AssistantQueryResponse {
  message: string;
  data: unknown;
  assistantSource?: 'openai' | 'rules';
  assistantHint?: string | null;
}

export interface HealthResponse {
  status: string;
  assistantLlm: 'openai' | null;
  openai?: {
    keyPresent: boolean;
    disabled: boolean;
    preferredModel: string;
  };
}

export interface WorkspaceInsightsResponse {
  analysis: string;
  source: 'openai' | 'rules';
}
