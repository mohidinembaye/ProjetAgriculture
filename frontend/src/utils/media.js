/**
 * Résolution prioritaire des vraies photos stockées dans MinIO
 * avec repli élégant sur les photos haute qualité locales.
 */

export function getProductFallbackImage(produit) {
  const titre = (produit?.titre || '').toLowerCase();
  if (titre.includes('mangue')) return '/images/prod_mangues_casamance.jpg';
  if (titre.includes('oignon') || titre.includes('soble') || titre.includes('tomate')) {
    return '/images/prod_oignon_potou.jpg';
  }
  if (titre.includes('riz') || titre.includes('ceeb')) return '/images/prod_riz_vallee.jpg';
  if (titre.includes('mil') || titre.includes('arachide') || titre.includes('maïs') || titre.includes('mais')) {
    return '/images/prod_mil_souna.jpg';
  }

  switch (produit?.categorie) {
    case 'FRUITS':
      return '/images/prod_mangues_casamance.jpg';
    case 'LEGUMES':
      return '/images/prod_oignon_potou.jpg';
    case 'CEREALES':
      return '/images/prod_riz_vallee.jpg';
    case 'TUBERCULES':
      return '/images/prod_mil_souna.jpg';
    default:
      return '/images/hero_senegal_harvest.jpg';
  }
}

export function getProductPrimaryImage(produit) {
  if (produit?.image_url) return produit.image_url;
  if (produit?.image_object_key) return `/api/images/produits/${produit.image_object_key}`;
  return getProductFallbackImage(produit);
}

export function getSignalementPrimaryImage(sig) {
  if (sig?.image_url) return sig.image_url;
  if (Array.isArray(sig?.images) && sig.images[0]?.object_key) {
    const bucket = sig.images[0].bucket || 'signalements';
    return `/api/images/${bucket}/${sig.images[0].object_key}`;
  }
  if (Array.isArray(sig?.images) && sig.images[0]?.objectKey) {
    const bucket = sig.images[0].bucket || 'signalements';
    return `/api/images/${bucket}/${sig.images[0].objectKey}`;
  }
  if (Array.isArray(sig?.image_keys) && sig.image_keys[0]) {
    return `/api/images/signalements/${sig.image_keys[0]}`;
  }
  return '/images/signalement_parcel_photo.jpg';
}

export function getDiagnosticPrimaryImage(diag) {
  if (diag?.image_url) return diag.image_url;
  if (diag?.image_key) return `/api/images/diagnostics/${diag.image_key}`;
  return '/images/disease_leaf_scan.jpg';
}
