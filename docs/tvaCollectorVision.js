/**
 * @file tvaCollectorVision.js
 * @version 2.1.0
 * @description Analyseur de tickets multi-taux et pont de synchronisation Blockchain CVNU.
 * Gère l'extraction fiscale et la redistribution RUP via Smart Contracts.
 */

const { ethers } = require("ethers");

// Configuration conforme aux Smart Contracts tvaCollector.sol et CORE_SYSTEM_CVNU.js
const FISCAL_CONFIG = {
    RATES: {
        STANDARD: 2000, // 20% (base 10000) [cite: 33]
        REDUCED: 550,   // 5.5% (base 10000) 
        INTERMEDIATE: 1000 // 10%
    },
    TAX_AI_RATE: 680,   // 6.8% (Contribution AGI pour redistribution RUP) 
    PRECISION: 10000
};

const ReceiptProcessor = {
    /**
     * Analyse et valide les données fiscales d'un ticket.
     * @param {Object} rawData Données extraites (Total TTC, HT, TVA, Enseigne).
     */
    processReceipt(rawData) {
        const htAmount = parseFloat(rawData.totalHT);
        const tvaAmount = parseFloat(rawData.tvaAmount);
        
        // Identification dynamique du taux (Ex: 20% pour Lidl/Super U, 5.5% pour Coccinelle)
        const detectedRate = this.detectRate(htAmount, tvaAmount);
        
        // Calcul de la contribution RUP (Taxe AI 6.8% prélevée sur la TVA collectée)
        const taxAIContribution = (tvaAmount * FISCAL_CONFIG.TAX_AI_RATE) / FISCAL_CONFIG.PRECISION;

        return {
            isValid: detectedRate !== null,
            detectedRate: detectedRate / 100 + "%",
            dataForContract: {
                // Montant HT converti en Wei pour la blockchain
                baseAmount: ethers.utils.parseUnits(htAmount.toFixed(2), "ether"),
                // Montant de la TVA à envoyer (msg.value) [cite: 35]
                tvaToPay: ethers.utils.parseUnits(tvaAmount.toFixed(2), "ether")
            },
            accounting: {
                rupFonds: taxAIContribution.toFixed(4),
                netState: (tvaAmount - taxAIContribution).toFixed(4)
            },
            metadata: {
                enseigne: rawData.enseigne,
                siret: rawData.siret, // [cite: 21]
                date: rawData.date
            }
        };
    },

    /**
     * Détecte le taux de TVA appliqué selon les données du justificatif.
     */
    detectRate(ht, tva) {
        const ratio = Math.round((tva / ht) * FISCAL_CONFIG.PRECISION);
        // Comparaison avec les paliers autorisés (marge d'erreur de 0.5%)
        if (Math.abs(ratio - FISCAL_CONFIG.RATES.STANDARD) < 50) return FISCAL_CONFIG.RATES.STANDARD;
        if (Math.abs(ratio - FISCAL_CONFIG.RATES.REDUCED) < 50) return FISCAL_CONFIG.RATES.REDUCED;
        return null;
    },

    /**
     * Exécute la transaction sur le Smart Contract tvaCollector.sol.
     */
    async syncToBlockchain(processedReceipt, wallet) {
        // Adresse du contrat déployé (tvaCollector.sol)
        const contractAddress = process.env.TVA_COLLECTOR_ADDRESS;
        const abi = [
            "function payTVA(uint256 _baseAmount) public payable",
            "event PaymentReceived(address indexed payer, uint256 amount, uint256 tvaAmount)"
        ];
        
        const contract = new ethers.Contract(contractAddress, abi, wallet);

        try {
            console.log(`📡 Injection Blockchain : ${processedReceipt.metadata.enseigne}...`);
            
            // Appel de payTVA : baseAmount en paramètre, TVA réelle en value 
            const tx = await contract.payTVA(
                processedReceipt.dataForContract.baseAmount, 
                { value: processedReceipt.dataForContract.tvaToPay }
            );

            const receipt = await tx.wait();
            console.log(`✅ Transaction validée : ${receipt.transactionHash}`);
            return receipt;
            
        } catch (error) {
            console.error("❌ Échec de synchronisation CVNU to RUP:", error.message);
            throw error;
        }
    }
};

module.exports = ReceiptProcessor;