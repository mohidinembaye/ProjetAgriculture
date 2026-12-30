import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestServer, registerAndLogin, TEST_CONFIG } from './helpers/testApp.js';
import { signWebhookPayload } from '../src/adapters/mobileMoneyAdapter.js';
import { hashPassword } from '../src/services/authService.js';

async function seedAdminAndAgent(stores) {
  const adminHash = await hashPassword('AdminPass@2026!');
  const agentHash = await hashPassword('AgentPass@2026!');
  const admin = await stores.userStore.create({
    email: 'admin.v2@projetagricole.sn',
    passwordHash: adminHash,
    nom: 'Admin V2',
    role: 'ADMIN'
  });
  const agent = await stores.userStore.create({
    email: 'agent.v2@projetagricole.sn',
    passwordHash: agentHash,
    nom: 'Agent V2',
    role: 'AGENT_TERRAIN'
  });
  return { admin, agent };
}

async function loginEmail(baseUrl, email, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  assert.equal(res.status, 200);
  return res.json();
}

async function createPublishedLot(baseUrl, agriToken, agentToken, titre, prix = 500, quantite = 100) {
  const sigRes = await fetch(`${baseUrl}/api/signalements`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${agriToken}`
    },
    body: JSON.stringify({
      titre,
      categorie: 'CEREALES',
      quantite,
      unite: 'kg',
      prix_souhaite: prix,
      region: 'Thiès',
      latitude: 14.79,
      longitude: -16.92
    })
  });
  assert.equal(sigRes.status, 201);
  const { signalement } = await sigRes.json();

  const assignRes = await fetch(`${baseUrl}/api/signalements/${signalement.id}/assigner`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${agentToken}` }
  });
  assert.equal(assignRes.status, 200);

  const collectRes = await fetch(`${baseUrl}/api/signalements/${signalement.id}/collecter`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${agentToken}`
    },
    body: JSON.stringify({ quantite_collectee: quantite, prix_unitaire: prix })
  });
  assert.equal(collectRes.status, 200);
  const collectBody = await collectRes.json();

  const pubRes = await fetch(`${baseUrl}/api/signalements/${signalement.id}/publier`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${agentToken}`
    },
    body: JSON.stringify({ prix_unitaire: prix })
  });
  assert.equal(pubRes.status, 200);
  const { produit } = await pubRes.json();

  return { signalement, produit, collectBody };
}

test('Vague 2 — Paiement Wave/OM initiation + webhook HMAC valide (200), signature invalide (401), idempotence', async () => {
  const srv = await createTestServer();
  try {
    await seedAdminAndAgent(srv.stores);
    const { token: agentToken } = await loginEmail(srv.baseUrl, 'agent.v2@projetagricole.sn', 'AgentPass@2026!');
    const { token: agriToken } = await registerAndLogin(srv.baseUrl, {
      email: 'agri.pay@test.sn',
      nom: 'Moussa Agri',
      role: 'AGRICULTEUR'
    });
    const { token: clientToken } = await registerAndLogin(srv.baseUrl, {
      email: 'client.pay@test.sn',
      nom: 'Awa Client',
      role: 'CLIENT'
    });
    const { token: otherClientToken } = await registerAndLogin(srv.baseUrl, {
      email: 'autre.pay@test.sn',
      nom: 'Autre Client',
      role: 'CLIENT'
    });

    const { produit } = await createPublishedLot(srv.baseUrl, agriToken, agentToken, 'Mil Souna V2', 500, 100);

    const cmdRes = await fetch(`${srv.baseUrl}/api/commandes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientToken}`
      },
      body: JSON.stringify({
        lignes: [{ produit_id: produit.id, quantite: 10 }],
        mode_paiement: 'WAVE',
        destinataire_nom: 'Awa Client',
        telephone: '+221771234567',
        region: 'Dakar',
        adresse_livraison: 'Plateau'
      })
    });
    assert.equal(cmdRes.status, 201);
    const { commande } = await cmdRes.json();
    assert.equal(commande.statut_paiement, 'EN_ATTENTE');

    // Autre client interdit (403)
    const forbidRes = await fetch(`${srv.baseUrl}/api/paiements/commandes/${commande.id}/initier`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${otherClientToken}`
      },
      body: JSON.stringify({ fournisseur: 'WAVE' })
    });
    assert.equal(forbidRes.status, 403);

    // Client propriétaire initie le paiement Wave
    const initRes = await fetch(`${srv.baseUrl}/api/paiements/commandes/${commande.id}/initier`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientToken}`
      },
      body: JSON.stringify({ fournisseur: 'WAVE' })
    });
    assert.equal(initRes.status, 200);
    const initBody = await initRes.json();
    assert.ok(initBody.paiement?.id);
    assert.ok(initBody.checkout_url.includes('wave'));
    assert.ok(initBody.reference_locale.startsWith('WV-'));

    const webhookPayload = {
      reference_externe: initBody.reference_locale,
      statut: 'SUCCES',
      montant: commande.montant_total
    };
    const rawBody = JSON.stringify(webhookPayload);

    // Signature invalide -> 401
    const badSigRes = await fetch(`${srv.baseUrl}/api/paiements/webhook/WAVE`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-payment-signature': '0'.repeat(64)
      },
      body: rawBody
    });
    assert.equal(badSigRes.status, 401);

    // Signature HMAC valide -> 200
    const secret = process.env.PAYMENT_WEBHOOK_SECRET || TEST_CONFIG.jwtSecret;
    const validSig = signWebhookPayload(rawBody, secret);
    const okRes = await fetch(`${srv.baseUrl}/api/paiements/webhook/WAVE`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-payment-signature': validSig
      },
      body: rawBody
    });
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.received, true);
    assert.equal(okBody.idempotent, false);
    assert.equal(okBody.paiement.statut, 'SUCCES');

    // Vérifier commande passée à PAYE
    const checkCmdRes = await fetch(`${srv.baseUrl}/api/commandes/${commande.id}`, {
      headers: { Authorization: `Bearer ${clientToken}` }
    });
    assert.equal(checkCmdRes.status, 200);
    const { commande: updatedCmd } = await checkCmdRes.json();
    assert.equal(updatedCmd.statut_paiement, 'PAYE');

    // Rejouer le même webhook -> idempotent
    const replayRes = await fetch(`${srv.baseUrl}/api/paiements/webhook/WAVE`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-payment-signature': validSig
      },
      body: rawBody
    });
    assert.equal(replayRes.status, 200);
    const replayBody = await replayRes.json();
    assert.equal(replayBody.idempotent, true);
  } finally {
    await srv.close();
  }
});

test('Vague 2 — Reçu paiements_agriculteurs SoD 3 états (A_DECAISSER -> DECAISSE admin -> PAYE agent) + ABAC + Audit caisse', async () => {
  const srv = await createTestServer();
  try {
    await seedAdminAndAgent(srv.stores);
    const otherAgentHash = await hashPassword('AgentPass@2026!');
    await srv.stores.userStore.create({
      email: 'agent2.v2@projetagricole.sn',
      passwordHash: otherAgentHash,
      nom: 'Agent 2 V2',
      role: 'AGENT_TERRAIN'
    });

    const { token: adminToken } = await loginEmail(srv.baseUrl, 'admin.v2@projetagricole.sn', 'AdminPass@2026!');
    const { token: agentToken } = await loginEmail(srv.baseUrl, 'agent.v2@projetagricole.sn', 'AgentPass@2026!');
    const { token: otherAgentToken } = await loginEmail(srv.baseUrl, 'agent2.v2@projetagricole.sn', 'AgentPass@2026!');
    const { token: agri1Token } = await registerAndLogin(srv.baseUrl, {
      email: 'agri1.recu@test.sn',
      nom: 'Ibrahima Fall',
      role: 'AGRICULTEUR'
    });
    const { token: agri2Token } = await registerAndLogin(srv.baseUrl, {
      email: 'agri2.recu@test.sn',
      nom: 'Fatou Diop',
      role: 'AGRICULTEUR'
    });

    const { collectBody } = await createPublishedLot(srv.baseUrl, agri1Token, agentToken, 'Riz Vallée', 1000, 50);
    const recu = collectBody.paiement_agriculteur;
    assert.ok(recu, 'Le reçu agriculteur doit être généré automatiquement à la collecte');
    assert.match(recu.numero_recu, /^REC-\d{4}-\d{4}$/);
    assert.equal(recu.montant_brut, 50000);
    assert.equal(recu.taux_commission_pct, 8);
    assert.equal(recu.montant_commission, 4000);
    assert.equal(recu.montant_net_producteur, 46000);
    assert.equal(recu.statut, 'A_DECAISSER');

    // Agriculteur 1 voit son reçu
    const mesRes = await fetch(`${srv.baseUrl}/api/paiements-agriculteurs/mes-paiements`, {
      headers: { Authorization: `Bearer ${agri1Token}` }
    });
    assert.equal(mesRes.status, 200);
    const mesBody = await mesRes.json();
    assert.equal(mesBody.paiements.length, 1);
    assert.equal(mesBody.paiements[0].id, recu.id);

    // Agriculteur 2 interdit sur le reçu d'Agriculteur 1 (403 ABAC)
    const abacRes = await fetch(`${srv.baseUrl}/api/paiements-agriculteurs/${recu.id}`, {
      headers: { Authorization: `Bearer ${agri2Token}` }
    });
    assert.equal(abacRes.status, 403);

    // Agent ne peut pas décaisser (403)
    const agentDisburseForbidden = await fetch(`${srv.baseUrl}/api/admin/paiements-agriculteurs/${recu.id}/decaisser`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agentToken}`
      },
      body: JSON.stringify({ mode_paiement: 'WAVE', reference_paiement: 'WV-NO' })
    });
    assert.equal(agentDisburseForbidden.status, 403);

    // Agent ne peut pas marquer PAYE avant décaissement admin (409)
    const payTooEarlyRes = await fetch(`${srv.baseUrl}/api/paiements-agriculteurs/${recu.id}/payer`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agentToken}`
      },
      body: JSON.stringify({ note_paiement: 'Trop tôt' })
    });
    assert.equal(payTooEarlyRes.status, 409);

    // Admin liste puis décaisse -> DECAISSE
    const adminListRes = await fetch(`${srv.baseUrl}/api/admin/paiements-agriculteurs`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(adminListRes.status, 200);
    const adminListBody = await adminListRes.json();
    assert.equal(adminListBody.paiements.length, 1);

    const disburseRes = await fetch(`${srv.baseUrl}/api/admin/paiements-agriculteurs/${recu.id}/decaisser`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        mode_paiement: 'WAVE',
        reference_paiement: 'WV-DEC-001'
      })
    });
    assert.equal(disburseRes.status, 200);
    const disburseBody = await disburseRes.json();
    assert.equal(disburseBody.paiement.statut, 'DECAISSE');
    assert.equal(disburseBody.paiement.mode_paiement, 'WAVE');
    assert.equal(disburseBody.paiement.reference_paiement, 'WV-DEC-001');
    assert.ok(disburseBody.paiement.decaisse_at);

    // Agent propriétaire voit ses reçus, autre agent voit 0
    const agentListBody = await (
      await fetch(`${srv.baseUrl}/api/paiements-agriculteurs`, {
        headers: { Authorization: `Bearer ${agentToken}` }
      })
    ).json();
    assert.equal(agentListBody.paiements.length, 1);

    const otherAgentListBody = await (
      await fetch(`${srv.baseUrl}/api/paiements-agriculteurs`, {
        headers: { Authorization: `Bearer ${otherAgentToken}` }
      })
    ).json();
    assert.equal(otherAgentListBody.paiements.length, 0);

    // Autre agent interdit sur PATCH payer (403)
    const otherAgentPayRes = await fetch(`${srv.baseUrl}/api/paiements-agriculteurs/${recu.id}/payer`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${otherAgentToken}`
      },
      body: JSON.stringify({ note_paiement: 'Tentative' })
    });
    assert.equal(otherAgentPayRes.status, 403);

    // Admin interdit sur PATCH payer (403 SoD)
    const adminPayForbidden = await fetch(`${srv.baseUrl}/api/paiements-agriculteurs/${recu.id}/payer`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({ note_paiement: 'Admin ne confirme pas remise' })
    });
    assert.equal(adminPayForbidden.status, 403);

    // Agent propriétaire confirme la remise terrain -> 200 PAYE
    const payRes = await fetch(`${srv.baseUrl}/api/paiements-agriculteurs/${recu.id}/payer`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agentToken}`
      },
      body: JSON.stringify({
        note_paiement: 'Remis en main propre après virement Wave'
      })
    });
    assert.equal(payRes.status, 200);
    const payBody = await payRes.json();
    assert.equal(payBody.paiement.statut, 'PAYE');
    assert.equal(payBody.paiement.note_paiement, 'Remis en main propre après virement Wave');
    assert.ok(payBody.paiement.paid_at);

    // Audit de la caisse : PAIEMENT_AGRI_CREATED, PAIEMENT_AGRI_DECAISSE, PAIEMENT_AGRI_PAYE présents
    const auditBody = await (
      await fetch(`${srv.baseUrl}/api/admin/audit`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      })
    ).json();
    const actions = new Set(auditBody.audits.map((a) => a.action));
    assert.ok(actions.has('PAIEMENT_AGRI_CREATED'));
    assert.ok(actions.has('PAIEMENT_AGRI_DECAISSE'));
    assert.ok(actions.has('PAIEMENT_AGRI_PAYE'));
    const agriAudits = auditBody.audits.filter((a) => a.entite_type === 'PAIEMENT_AGRI');
    assert.equal(agriAudits.length, 3);
  } finally {
    await srv.close();
  }
});

test('Vague 2 — Auth téléphone +221 + OTP + login PIN + verrou brute-force (429) + refus ADMIN (403)', async () => {
  const srv = await createTestServer();
  try {
    // 1. Demande OTP
    const otpRes = await fetch(`${srv.baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ telephone: '77 123 45 67', purpose: 'REGISTER' })
    });
    assert.equal(otpRes.status, 200);
    const otpBody = await otpRes.json();
    assert.ok(otpBody.message);
    assert.match(otpBody.dev_otp, /^\d{6}$/);

    // 2. Tentative auto-attribution ADMIN -> 403
    const forbidRes = await fetch(`${srv.baseUrl}/api/auth/register-phone`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        telephone: '+221771234567',
        pin: '1234',
        otp_code: otpBody.dev_otp,
        nom: 'Malveillant',
        role: 'ADMIN'
      })
    });
    assert.equal(forbidRes.status, 403);

    // 3. Inscription téléphone valide
    const regRes = await fetch(`${srv.baseUrl}/api/auth/register-phone`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        telephone: '771234567',
        pin: '2580',
        otp_code: otpBody.dev_otp,
        nom: 'Ousmane Ndiaye',
        role: 'AGRICULTEUR',
        region: 'Kaolack'
      })
    });
    assert.equal(regRes.status, 201);
    const regBody = await regRes.json();
    assert.equal(regBody.user.telephone, '+221771234567');
    assert.equal(regBody.user.telephone_verifie, true);
    assert.equal(regBody.user.pin_hash, undefined);
    assert.equal(regBody.user.password_hash, undefined);
    assert.ok(regBody.token);

    // 4. Connexion PIN valide
    const loginOkRes = await fetch(`${srv.baseUrl}/api/auth/login-phone`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ telephone: '+221 77 123 45 67', pin: '2580' })
    });
    assert.equal(loginOkRes.status, 200);
    const loginOkBody = await loginOkRes.json();
    assert.ok(loginOkBody.token);
    assert.equal(loginOkBody.user.pin_hash, undefined);

    // 5. Brute-force : 4 échecs -> 401, 5e échec -> 429
    for (let i = 1; i <= 4; i += 1) {
      const failRes = await fetch(`${srv.baseUrl}/api/auth/login-phone`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ telephone: '+221771234567', pin: '0000' })
      });
      assert.equal(failRes.status, 401, `Échec ${i} doit renvoyer 401`);
    }

    const fifthRes = await fetch(`${srv.baseUrl}/api/auth/login-phone`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ telephone: '+221771234567', pin: '0000' })
    });
    assert.equal(fifthRes.status, 429);

    // Même avec le bon PIN, le compte reste verrouillé -> 429
    const lockedRes = await fetch(`${srv.baseUrl}/api/auth/login-phone`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ telephone: '+221771234567', pin: '2580' })
    });
    assert.equal(lockedRes.status, 429);
  } finally {
    await srv.close();
  }
});

test('Vague 2 — Pagination optionnelle rétrocompatible (?limit=1&offset=0)', async () => {
  const srv = await createTestServer();
  try {
    await seedAdminAndAgent(srv.stores);
    const { token: adminToken } = await loginEmail(srv.baseUrl, 'admin.v2@projetagricole.sn', 'AdminPass@2026!');
    const { token: agentToken } = await loginEmail(srv.baseUrl, 'agent.v2@projetagricole.sn', 'AgentPass@2026!');
    const { token: agriToken } = await registerAndLogin(srv.baseUrl, {
      email: 'agri.page@test.sn',
      nom: 'Agri Page',
      role: 'AGRICULTEUR'
    });
    const { token: clientToken } = await registerAndLogin(srv.baseUrl, {
      email: 'client.page@test.sn',
      nom: 'Client Page',
      role: 'CLIENT'
    });

    const { produit: p1 } = await createPublishedLot(srv.baseUrl, agriToken, agentToken, 'Lot 1', 300, 50);
    await createPublishedLot(srv.baseUrl, agriToken, agentToken, 'Lot 2', 400, 50);

    // Créer 2 commandes
    for (let i = 0; i < 2; i += 1) {
      const cRes = await fetch(`${srv.baseUrl}/api/commandes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${clientToken}`
        },
        body: JSON.stringify({
          lignes: [{ produit_id: p1.id, quantite: 1 }],
          mode_paiement: 'LIVRAISON'
        })
      });
      assert.equal(cRes.status, 201);
    }

    // Sans limit/offset : rétrocompatible
    const prodAll = await (await fetch(`${srv.baseUrl}/api/boutique/produits`)).json();
    assert.equal(prodAll.produits.length, 2);

    // Avec ?limit=1&offset=0
    const prodPage = await (await fetch(`${srv.baseUrl}/api/boutique/produits?limit=1&offset=0`)).json();
    assert.equal(prodPage.produits.length, 1);
    assert.equal(prodPage.pagination.total, 2);

    const cmdPage = await (
      await fetch(`${srv.baseUrl}/api/commandes?limit=1&offset=0`, {
        headers: { Authorization: `Bearer ${clientToken}` }
      })
    ).json();
    assert.equal(cmdPage.commandes.length, 1);
    assert.equal(cmdPage.pagination.total, 2);

    const sigPage = await (
      await fetch(`${srv.baseUrl}/api/signalements?limit=1&offset=0`, {
        headers: { Authorization: `Bearer ${agriToken}` }
      })
    ).json();
    assert.equal(sigPage.signalements.length, 1);
    assert.equal(sigPage.pagination.total, 2);

    const usersPage = await (
      await fetch(`${srv.baseUrl}/api/admin/users?limit=1&offset=0`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      })
    ).json();
    assert.equal(usersPage.users.length, 1);
    assert.ok(usersPage.pagination.total >= 4);

    const auditPage = await (
      await fetch(`${srv.baseUrl}/api/admin/audit?limit=1&offset=0`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      })
    ).json();
    assert.equal(auditPage.audits.length, 1);
    assert.ok(auditPage.pagination.total > 1);
  } finally {
    await srv.close();
  }
});

test('Vague 2 — Caisse Admin : compte rendu des agents (encaissements_par_agent) & journal_transactions complet', async () => {
  const srv = await createTestServer();
  try {
    await seedAdminAndAgent(srv.stores);
    const { token: adminToken } = await loginEmail(srv.baseUrl, 'admin.v2@projetagricole.sn', 'AdminPass@2026!');
    const { token: agentToken } = await loginEmail(srv.baseUrl, 'agent.v2@projetagricole.sn', 'AgentPass@2026!');
    const { token: agriToken } = await registerAndLogin(srv.baseUrl, {
      email: 'agri.caisse@test.sn',
      nom: 'Agri Caisse',
      role: 'AGRICULTEUR'
    });
    const { token: clientToken } = await registerAndLogin(srv.baseUrl, {
      email: 'client.caisse@test.sn',
      nom: 'Client Caisse',
      role: 'CLIENT'
    });

    const { produit, collectBody } = await createPublishedLot(srv.baseUrl, agriToken, agentToken, 'Arachide Caisse', 600, 100);
    const recu = collectBody.paiement_agriculteur;

    // Admin décaisse puis agent confirme paiement producteur
    assert.equal(
      (await fetch(`${srv.baseUrl}/api/admin/paiements-agriculteurs/${recu.id}/decaisser`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ mode_paiement: 'ESPECES', reference_paiement: 'ESP-01' })
      })).status,
      200
    );
    assert.equal(
      (await fetch(`${srv.baseUrl}/api/paiements-agriculteurs/${recu.id}/payer`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agentToken}` },
        body: JSON.stringify({ note_paiement: 'Payé' })
      })).status,
      200
    );

    // Commande client livrée par l'agent (encaissement terrain)
    const cmdRes = await fetch(`${srv.baseUrl}/api/commandes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${clientToken}` },
      body: JSON.stringify({
        lignes: [{ produit_id: produit.id, quantite: 10 }],
        mode_paiement: 'LIVRAISON'
      })
    });
    assert.equal(cmdRes.status, 201);
    const { commande } = await cmdRes.json();

    for (const statut of ['EN_PREPARATION', 'EXPEDIEE', 'LIVREE']) {
      const stRes = await fetch(`${srv.baseUrl}/api/commandes/${commande.id}/statut`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agentToken}` },
        body: JSON.stringify({ statut })
      });
      assert.equal(stRes.status, 200);
    }

    const caisseRes = await fetch(`${srv.baseUrl}/api/admin/caisse`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(caisseRes.status, 200);
    const { caisse } = await caisseRes.json();

    assert.ok(Array.isArray(caisse.encaissements_par_agent));
    assert.equal(caisse.encaissements_par_agent.length, 1);
    const ag = caisse.encaissements_par_agent[0];
    assert.equal(ag.nb_commandes_livrees, 1);
    assert.equal(ag.total_encaisse, 6000);
    assert.equal(ag.nb_paiements_agri, 1);
    assert.equal(ag.total_verse_agriculteurs, recu.montant_net_producteur);

    assert.ok(Array.isArray(caisse.journal_transactions));
    const types = new Set(caisse.journal_transactions.map((t) => t.type));
    assert.ok(types.has('COMMANDE_CLIENT'));
    assert.ok(types.has('ENCAISSEMENT_AGENT'));
    assert.ok(types.has('DECAISSEMENT_ADMIN'));
    assert.ok(types.has('PAIEMENT_PRODUCTEUR'));
  } finally {
    await srv.close();
  }
});
