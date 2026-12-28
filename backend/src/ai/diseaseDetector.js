import { AppError } from '../utils/errors.js';
import { SUPPORTED_CROPS } from './yieldPredictor.js';

export const DISEASE_CATALOG = {
  TOMATE: {
    maladie_detectee: 'Mildiou',
    score_confiance: 0.87,
    recommandations: [
      'Éliminer et brûler les feuilles atteintes pour limiter la propagation fongique.',
      'Appliquer un traitement cuprique (bouillie bordelaise) en respectant les doses homologuées.',
      'Éviter l’arrosage par aspersion en fin de journée et espacer les plants.'
    ]
  },
  MAIS: {
    maladie_detectee: 'Helminthosporiose',
    score_confiance: 0.84,
    recommandations: [
      'Pratiquer une rotation culturale avec une légumineuse (arachide ou niébé).',
      'Enfouir les résidus de récolte infectés après la moisson.',
      'Utiliser des variétés tolérantes lors du prochain semis.'
    ]
  },
  MIL: {
    maladie_detectee: 'Mildiou du mil',
    score_confiance: 0.85,
    recommandations: [
      'Arracher précocement les plants présentant des symptômes de phyllodie.',
      'Traiter les semences avant semis avec un fongicide adapté.'
    ]
  },
  RIZ: {
    maladie_detectee: 'Pyriculariose',
    score_confiance: 0.86,
    recommandations: [
      'Réguler les apports en azote pour éviter une végétation excessive.',
      'Maintenir une lame d’eau régulière sur la parcelle.'
    ]
  },
  ARACHIDE: {
    maladie_detectee: 'Cercosporiose',
    score_confiance: 0.83,
    recommandations: [
      'Respecter une rotation de 3 ans sans arachide sur la même parcelle.',
      'Appliquer un traitement fongicide préventif en cas de forte humidité.'
    ]
  },
  OIGNON: {
    maladie_detectee: 'Alternariose',
    score_confiance: 0.85,
    recommandations: [
      'Réduire l’humidité foliaire en privilégiant l’irrigation au goutte-à-goutte.',
      'Éliminer les fanes infectées dès l’apparition des taches pourpres.'
    ]
  },
  MANGUE: {
    maladie_detectee: 'Anthracnose',
    score_confiance: 0.88,
    recommandations: [
      'Tailler les branches mortes pour aérer la couronne du manguier.',
      'Protéger les inflorescences en période humide par un traitement adapté.'
    ]
  }
};

export function createDiseaseDetector() {
  return {
    async detect({ culture, imageBuffer }) {
      const normalizedCulture = typeof culture === 'string' ? culture.trim().toUpperCase() : '';
      if (!SUPPORTED_CROPS.has(normalizedCulture)) {
        throw new AppError(
          400,
          `Culture non supportée (${Array.from(SUPPORTED_CROPS).join(', ')})`,
          'UNSUPPORTED_CULTURE'
        );
      }

      if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length < 12) {
        throw new AppError(400, 'Image invalide ou corrompue pour analyse CV', 'INVALID_IMAGE');
      }

      const profile = DISEASE_CATALOG[normalizedCulture];
      return {
        maladie_detectee: profile.maladie_detectee,
        score_confiance: profile.score_confiance,
        recommandations: [...profile.recommandations]
      };
    }
  };
}
