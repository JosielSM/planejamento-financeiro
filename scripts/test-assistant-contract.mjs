import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const server = await readFile(new URL("../src/server.mjs", import.meta.url), "utf8");
const client = await readFile(new URL("../public/js/10-assistant.js", import.meta.url), "utf8");
const view = await readFile(new URL("../src/views/partials/assistant.html", import.meta.url), "utf8");
const styles = await readFile(new URL("../public/css/assistant.css", import.meta.url), "utf8");
const config = await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8");
const layout = await readFile(new URL("../src/views/layout.html", import.meta.url), "utf8");
const scripts = await readFile(new URL("../src/views/partials/scripts.html", import.meta.url), "utf8");

assert.match(config, /"ai"\s*:\s*\{\s*"binding"\s*:\s*"AI"/s);
assert.match(server, /app\.post\("\/api\/assistant\/interpret"/);
assert.match(server, /const user = await requireAuth\(request, response\)/);
assert.match(server, /message\.length > 500/);
assert.match(server, /response_format:\s*\{\s*type:\s*"json_schema"/s);
assert.match(server, /normalizeAssistantAction\(extractAssistantJson\(aiResult\)\)/);
assert.match(server, /Nunca autorize exclusão, transferência bancária, compra, investimento/);

assert.match(view, /id="aiAssistantBubble"/);
assert.match(view, /id="aiAssistantBackdrop"/);
assert.match(view, /aria-modal="true"/);
assert.match(view, /id="aiAssistantMicrophone"/);
assert.match(view, /A IA sempre pede sua confirmação antes de alterar dados/);
assert.match(layout, /href="\/css\/assistant\.css"/);
assert.match(layout, /\{\{assistant\}\}/);
assert.match(scripts, /src="\/js\/10-assistant\.js"/);
assert.match(styles, /\.ai-assistant-bubble/);
assert.match(styles, /\.ai-assistant-backdrop[\s\S]*background:\s*#03080edb/);
assert.match(styles, /body\.assistant-open\s*\{\s*overflow:\s*hidden/);
assert.match(styles, /height:\s*calc\(var\(--assistant-viewport-height, 100dvh\) - 16px\)/);
assert.match(styles, /\.ai-assistant\.keyboard-open \.ai-assistant-suggestions/);
assert.match(styles, /@media \(max-width: 760px\)/);
assert.match(styles, /prefers-reduced-motion/);

assert.match(client, /window\.SpeechRecognition \|\| window\.webkitSpeechRecognition/);
assert.match(client, /Capacitor\?\.Plugins\?\.SpeechRecognition/);
assert.match(client, /requestPermissions\(\)/);
assert.match(client, /popup:\s*true/);
assert.match(client, /window\.visualViewport\?\.addEventListener\("resize", updateAssistantViewport\)/);
assert.match(client, /if \(!assistantUsesTouchLayout\(\)\) aiAssistantInput\.focus\(\)/);
assert.match(client, /await askConfirmation\(/);
assert.match(client, /aiAssistantBackdrop\.hidden = !open/);
assert.match(client, /classList\.toggle\("assistant-open", open\)/);
assert.match(client, /await createTransaction\(/);
assert.match(client, /await createSavingsGoal\(/);
assert.match(client, /await addSavingsDeposit\(/);
assert.match(client, /localAssistantInterpret\(message\)/);
assert.doesNotMatch(client, /deleteTransaction\(|deleteSavingsGoal\(|resetMonthData\(/);

console.log("Contrato do assistente financeiro validado.");
