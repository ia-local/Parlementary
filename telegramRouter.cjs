/**
 * @file telegramRouter.cjs
 * @version 2.5.0-RESILIENT
 * @description Pilotage Telegram avec Dépaquetage Récursif du Kernel
 */

const { Telegraf } = require('telegraf');
const Groq = require('groq-sdk');
const path = require('path');

// 1. CHARGEMENT DU MODULE
const KERNEL_PATH = path.join(__dirname, 'docs', 'CORE_SYSTEM_CVNU.js');
const RAW_MODULE = require(KERNEL_PATH);

// 2. LOGIQUE DE DÉPAQUETAGE (Anti-Erreur Critique)
// Si RAW_MODULE contient 'default', on descend d'un niveau. Sinon on prend RAW_MODULE.
const CVNU_MODULE = RAW_MODULE.default ? RAW_MODULE.default : RAW_MODULE;

const system = CVNU_MODULE.system;
const KERNEL = CVNU_MODULE.KERNEL;
const CVNU_SYSTEM = CVNU_MODULE.CVNU_SYSTEM;

// 3. VÉRIFICATION AVEC LOGS DE DEBUG
if (!system) {
    console.error("❌ ERREUR STRUCTURELLE");
    console.log("Contenu de RAW_MODULE :", Object.keys(RAW_MODULE));
    if (RAW_MODULE.default) {
        console.log("Contenu de RAW_MODULE.default :", Object.keys(RAW_MODULE.default));
    }
    process.exit(1);
}

// 4. INITIALISATION
const bot = new Telegraf('');
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

console.log(`✅ Kernel CVNU v${KERNEL.VERSION || '2.5.0'} synchronisé.`);

// 5. MIDDLEWARE D'AUDIT
bot.use(async (ctx, next) => {
    const start = Date.now();
    await next();
    const ms = Date.now() - start;
    try {
        system.createMessageInstance('SYSTEM', `Telegram: ${ctx.updateType} | ${ms}ms`);
    } catch (e) {}
});

// 6. COMMANDES SYSTÈME
const commands = ['start', 'cvnu', 'rib', 'audit', 'bp', 'save', 'stats'];

commands.forEach(cmd => {
    bot.command(cmd, async (ctx) => {
        try {
            // Utilisation directe du moteur de réponse du Kernel
            const response = system.onCommandReceive(`/${cmd}`, { userId: ctx.from.id });
            await ctx.replyWithMarkdown(`\`\`\`\n${response}\n\`\`\``);
        } catch (err) {
            ctx.reply(`❌ Erreur Kernel: ${err.message}`);
        }
    });
});

// 7. INTELLIGENCE ARTIFICIELLE (Llama 3.1)
bot.on('text', async (ctx) => {
    if (ctx.message.text.startsWith('/')) return;

    try {
        await ctx.sendChatAction('typing');
        const completion = await groq.chat.completions.create({
            messages: [
                { role: "system", content: "Tu es gemCVNU, l'AGI de la République Numérique." },
                { role: "user", content: ctx.message.text }
            ],
            model: "llama-3.1-8b-instant",
        });

        const reply = completion.choices[0].message.content;
        
        // Valorisation fiscale
        const words = ctx.message.text.split(/\s+/).length;
        const valuation = system.processEarningsWithTax(words * 0.5, "Cognition Telegram");

        await ctx.reply(`${reply}\n\n[VALORISATION] : +${valuation["NET À PAYER (RUP)"]} | Axe: IA`);
    } catch (error) {
        ctx.reply("⚠️ Liaison AGI interrompue.");
    }
});

bot.launch();
console.log("🚀 gemCVNU est en ligne sur Telegram.");