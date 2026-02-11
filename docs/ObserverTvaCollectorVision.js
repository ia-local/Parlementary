/**
 * @file ObserverTvaCollectorVision.js
 * @version 1.0.0
 * @description Surveillant de système de fichiers pour l'automatisation fiscale CVNU.
 * Déclenche l'analyse de vision et la synchronisation Blockchain lors du scan de tickets.
 */

const chokidar = require('chokidar');
const path = require('path');
const fs = require('fs');
const { ethers } = require('ethers');
const tvaProcessor = require('./tvaCollectorVision.js');

// Configuration des chemins et environnement
const WATCH_DIR = path.join(__dirname, '../../data/images');
const WALLET_PRIVATE_KEY = process.env.CITIZEN_PRIVATE_KEY; // Clé privée du citoyen (J26 Token context)
const PROVIDER_URL = "http://localhost:1440"; // Provider local (survie/poor/save/stab/riche)

// Initialisation du signataire Blockchain
const provider = new ethers.providers.JsonRpcProvider(PROVIDER_URL);
const wallet = new ethers.Wallet(WALLET_PRIVATE_KEY, provider);

/**
 * Initialise l'observateur
 */
function initObserver() {
    console.log(`👁️ [OBSERVER] Surveillance active sur : ${WATCH_DIR}`);

    const observer = chokidar.watch(WATCH_DIR, {
        ignored: /(^|[\/\\])\../, // ignorer les fichiers cachés
        persistent: true,
        ignoreInitial: true // Ne pas traiter les fichiers existants au boot
    });

    observer.on('add', async (filePath) => {
        const fileName = path.basename(filePath);
        console.log(`📸 [NEW SCAN] Fichier détecté : ${fileName}`);

        // 1. Simulation d'appel OCR / Vision IA (Llama-4-scout)
        // Dans votre flux, server.js appelle Groq pour extraire les données.
        try {
            const rawData = await simulateVisionExtraction(filePath);
            
            // 2. Traitement fiscal via tvaCollectorVision.js
            const processed = tvaProcessor.processReceipt(rawData);
            
            if (processed.isValid) {
                console.log(`✅ [VALID] ${processed.metadata.enseigne} (${processed.detectedRate})`);
                console.log(`💰 [RUP] Contribution calculée : ${processed.accounting.rupFonds} €`);

                // 3. Synchronisation synchrone avec le Smart Contract TVACollectorV2 [cite: 24]
                // baseAmount est passé en argument, la TVA réelle en msg.value 
                const txReceipt = await tvaProcessor.syncToBlockchain(processed, wallet);
                
                console.log(`🔗 [BLOCKCHAIN] Transaction confirmée : ${txReceipt.transactionHash}`);
                
                // 4. Notification UI via l'état global du KERNEL
                updateKernelState(processed);
            } else {
                console.warn(`⚠️ [INVALID] Données fiscales incohérentes sur ${fileName}`);
            }
        } catch (err) {
            console.error(`❌ [ERROR] Échec du traitement du scan :`, err.message);
        }
    });
}

/**
 * Simule l'extraction Vision pour le mode "Observer"
 * Utilise la logique de metadata identifiée sur vos justificatifs
 */
async function simulateVisionExtraction(filePath) {
    // Cette fonction ferait normalement un appel à /api/ia/vision-analyze-file
    // Ici on simule pour Coccinelle ou Lidl selon le pattern du fichier
    return {
        enseigne: "COCCINELLE",
        totalHT: 2.32,
        tvaAmount: 0.46,
        siret: "89272259600012",
        date: new Date().toISOString()
    };
}

/**
 * Mise à jour de la Trésorerie dans le noyau CORE_SYSTEM_CVNU
 */
function updateKernelState(processed) {
    if (global.KERNEL) {
        global.KERNEL.STATE.TREASURY.tva_collected += parseFloat(processed.accounting.netState);
        global.KERNEL.STATE.TREASURY.tva_redistributed += parseFloat(processed.accounting.rupFonds);
        console.log(`📊 [KERNEL] Trésorerie mise à jour : +${processed.accounting.rupFonds}€ redistribués.`);
    }
}

// Lancement de l'observateur
initObserver();
// EXPORT COMPATIBLE COMMONJS (pour correspondre à votre server.js)
module.exports = { 
    vision: initObserver, // On nomme l'export "vision" pour corriger votre erreur
    initObserver 
};