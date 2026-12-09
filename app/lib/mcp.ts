/**
 * Constantes do conector MCP do Perceva.
 *
 * Nenhuma delas é segredo. O endpoint da Edge Function é público e o client
 * OAuth é público e pré-registrado (Dynamic Client Registration está OFF),
 * então embutir no bundle não expõe nada: o token de acesso é sempre o do
 * login do próprio usuário, emitido pelo Supabase Auth no fluxo de consent.
 *
 * São constantes de build e não `app_config` de propósito — a tela que as
 * usa é instrucional, e um valor errado ali vira "os passos não funcionam",
 * nunca uma falha silenciosa de runtime.
 */

import { Platform } from 'react-native';

export const MCP_CONNECTOR_URL =
  'https://uneqnpyzevosznwkmvvo.supabase.co/functions/v1/perceva-mcp';

export const MCP_CLIENT_ID = 'e89d46ae-194b-4318-9320-415bcbf84950';

/** Where custom connectors are added. The menu is "Customize > Connectors"
 *  since 2026 (claude.com/docs/connectors/custom/remote-mcp); the old
 *  /settings/connectors path predates it. */
export const CLAUDE_CONNECTORS_URL = 'https://claude.ai/customize/connectors';

/** The Projects list — where the diary project is created. */
export const CLAUDE_PROJECTS_URL = 'https://claude.ai/projects';

/** Sign in / create an account. */
export const CLAUDE_SIGNUP_URL = 'https://claude.ai/login';

/** The Claude app on Google Play (package com.anthropic.claude). */
export const CLAUDE_APP_PLAY_URL =
  'https://play.google.com/store/apps/details?id=com.anthropic.claude';

/** The Claude app on the App Store ("Claude by Anthropic", Anthropic PBC). */
export const CLAUDE_APP_STORE_URL = 'https://apps.apple.com/app/claude-by-anthropic/id6473753684';

/** The Claude app in this phone's own store: the iPhone never sees Google
 *  Play (App Review 2.3.10), Android and the web keep the Play link. */
export const CLAUDE_APP_URL = Platform.OS === 'ios' ? CLAUDE_APP_STORE_URL : CLAUDE_APP_PLAY_URL;
