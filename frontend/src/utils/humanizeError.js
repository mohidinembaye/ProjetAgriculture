/**
 * Transforme les erreurs API/réseau en messages humains chaleureux,
 * sans jamais exposer de codes HTTP bruts anxiogènes à l'utilisateur.
 */
function stripHttpJargon(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/\[?\b(Erreur\s*)?HTTP\s*\d{3}\b\]?\s*:?\s*/gi, '')
    .replace(/\b(400|401|403|404|405|409|500|502|503)\s*(Forbidden|Unauthorized|Bad Request|Conflict|Not Found)?\s*[-—:]?\s*/gi, '')
    .trim();
}

export function humanizeError(err, fallbackContext = '') {
  const status = err?.status;
  const code = err?.code;
  const rawMessage = stripHttpJargon(err?.message || (typeof err === 'string' ? err : ''));

  if (status === 401 || code === 'UNAUTHORIZED' || code === 'INVALID_CREDENTIALS') {
    if (fallbackContext === 'auth') {
      return {
        tone: 'warning',
        title: 'Identifiants à vérifier',
        message: 'Votre email ou votre mot de passe ne semble pas correspondre. Vérifiez vos informations et réessayez.'
      };
    }
    return {
      tone: 'info',
      title: 'Connexion nécessaire',
      message: 'Connectez-vous à votre espace ProjetAgricole pour effectuer cette action.'
    };
  }

  if (status === 403 || code === 'FORBIDDEN') {
    return {
      tone: 'warning',
      title: 'Accès réservé',
      message:
        rawMessage ||
        'Cet espace ou cette ressource appartient à un autre profil. Contactez votre coopérative si besoin.'
    };
  }

  if (status === 409) {
    if (err?.details?.produit_id || code === 'INSUFFICIENT_STOCK' || rawMessage.toLowerCase().includes('stock')) {
      return {
        tone: 'warning',
        title: 'Stock mis à jour à l’instant',
        message:
          'La quantité demandée dépasse le stock fraîchement disponible. Ajustez votre panier en un clic !',
        details: err?.details
      };
    }
    if (fallbackContext === 'auth' || rawMessage.toLowerCase().includes('email') || rawMessage.toLowerCase().includes('existe')) {
      return {
        tone: 'info',
        title: 'Compte déjà créé',
        message: 'Cette adresse email est déjà enregistrée. Vous pouvez vous connecter directement !'
      };
    }
    return {
      tone: 'warning',
      title: 'Action déjà traitée',
      message: rawMessage || 'Cet élément a déjà changé d’état récemment. Nous actualisons vos données.'
    };
  }

  if (status === 404 || code === 'NOT_FOUND') {
    return {
      tone: 'info',
      title: 'Élément introuvable',
      message: rawMessage || 'Nous n’avons pas retrouvé cet élément. Il a peut-être été mis à jour.'
    };
  }

  if (status >= 500 || err?.name === 'TypeError') {
    return {
      tone: 'error',
      title: 'Connexion momentanément perturbée',
      message: 'Nos services agricoles mettent un instant à répondre. Réessayez dans quelques secondes.'
    };
  }

  return {
    tone: 'error',
    title: 'Petite vérification requise',
    message: rawMessage || 'Certaines informations semblent incomplètes. Vérifiez les champs indiqués.'
  };
}
