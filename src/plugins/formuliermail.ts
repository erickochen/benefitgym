// The mail of a form in Dutch, through the hook that runs before every mail a plugin sends.
import { definePlugin, type EmailBeforeSendEvent, type PluginContext } from "emdash";
import { FORMULIEREN, inHetNederlands } from "../formuliermail";
import { FORMULIERMAIL_ID, FORMULIERMAIL_VERSIE } from "./formuliermail-id.mjs";

async function voorVersturen(event: EmailBeforeSendEvent, ctx: PluginContext) {
	if (event.source !== FORMULIEREN) return event.message;
	const mail = inHetNederlands(event.message);
	if (mail === event.message) ctx.log.warn("Form mail kept its English shape", { subject: mail.subject });
	return mail;
}

export function createPlugin() {
	return definePlugin({
		id: FORMULIERMAIL_ID,
		version: FORMULIERMAIL_VERSIE,
		// EmDash registers an email hook only with this capability.
		capabilities: ["hooks.email-events:register"],
		// A hook that fails lets the mail go out as it came, rather than stopping it.
		hooks: { "email:beforeSend": { handler: voorVersturen, errorPolicy: "continue" } },
	});
}
