import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { AppError } from '../utils/errors.js';

const scryptAsync = promisify(crypto.scrypt);
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 };
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SENEGAL_PHONE_REGEX = /^\+2217[05678]\d{7}$/;
const PIN_REGEX = /^\d{4,6}$/;
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const LOGIN_MAX_FAILED_ATTEMPTS = 5;
const LOGIN_LOCK_MINUTES = 15;

export function normalizeSenegalPhone(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') {
    return null;
  }
  let cleaned = String(raw).trim().replace(/[\s\-().]/g, '');
  if (cleaned.startsWith('00221')) {
    cleaned = `+221${cleaned.slice(5)}`;
  } else if (cleaned.startsWith('221') && cleaned.length === 12) {
    cleaned = `+${cleaned}`;
  } else if (/^7[05678]\d{7}$/.test(cleaned)) {
    cleaned = `+221${cleaned}`;
  }
  return SENEGAL_PHONE_REGEX.test(cleaned) ? cleaned : null;
}

function hashOtpCode(code, secret) {
  return crypto.createHmac('sha256', String(secret)).update(String(code)).digest('hex');
}

function verifyOtpHash(code, storedHash, secret) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const expected = hashOtpCode(code, secret);
  if (expected.length !== storedHash.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(storedHash, 'hex'));
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt, 64, SCRYPT_OPTIONS);
  return `${salt}:${Buffer.from(derived).toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string' || !storedHash.includes(':')) {
    return false;
  }
  const [salt, hashHex] = storedHash.split(':');
  if (!salt || !hashHex) return false;
  const expectedBuf = Buffer.from(hashHex, 'hex');
  if (expectedBuf.length === 0) return false;
  const derivedBuf = Buffer.from(await scryptAsync(password, salt, expectedBuf.length, SCRYPT_OPTIONS));
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, 'utf8');
  return buf.toString('base64url');
}

function base64UrlDecode(str) {
  return Buffer.from(str, 'base64url').toString('utf8');
}

export function signJwt(payload, secret, expiresInSeconds = 86400) {
  if (!secret || String(secret).trim() === '') {
    throw new Error('JWT_SECRET manquant pour signer le jeton');
  }
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const fullPayload = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: now,
      exp: now + expiresInSeconds
    })
  );
  const signingInput = `${header}.${fullPayload}`;
  const signature = crypto.createHmac('sha256', secret).update(signingInput).digest('base64url');
  return `${signingInput}.${signature}`;
}

export function verifyJwt(token, secret) {
  if (!secret || String(secret).trim() === '') {
    throw new Error('JWT_SECRET manquant pour vérifier le jeton');
  }
  if (!token || typeof token !== 'string') {
    throw new AppError(401, 'Jeton d\'authentification manquant', 'UNAUTHORIZED');
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new AppError(401, 'Jeton d\'authentification malformé', 'UNAUTHORIZED');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto.createHmac('sha256', secret).update(signingInput).digest();
  const actualSig = Buffer.from(signatureB64, 'base64url');

  if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
    throw new AppError(401, 'Signature JWT invalide', 'UNAUTHORIZED');
  }

  let header;
  try {
    header = JSON.parse(base64UrlDecode(headerB64));
  } catch {
    throw new AppError(401, 'En-tête JWT invalide', 'UNAUTHORIZED');
  }
  if (!header || header.alg !== 'HS256') {
    throw new AppError(401, 'Algorithme JWT non supporté', 'UNAUTHORIZED');
  }

  let claims;
  try {
    claims = JSON.parse(base64UrlDecode(payloadB64));
  } catch {
    throw new AppError(401, 'Payload JWT invalide', 'UNAUTHORIZED');
  }

  if (!claims || typeof claims.sub !== 'string' || !UUID_REGEX.test(claims.sub)) {
    throw new AppError(401, 'Sujet JWT invalide', 'UNAUTHORIZED');
  }

  const now = Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp) || claims.exp <= now) {
    throw new AppError(401, 'Session expirée', 'TOKEN_EXPIRED');
  }

  return claims;
}

export function toPublicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email ?? null,
    telephone: user.telephone ?? null,
    telephone_verifie: Boolean(user.telephone_verifie),
    nom: user.nom,
    role: user.role,
    region: user.region ?? null,
    latitude: user.latitude ?? null,
    longitude: user.longitude ?? null,
    is_active: Boolean(user.is_active),
    created_at: user.created_at
  };
}

export function createAuthService({ userStore, auditStore, config }) {
  return {
    async register(input, { ipAddress = null } = {}) {
      const requestedRole = input?.role;
      // 403 prioritaire avant 400/409 si tentative d'auto-attribution ADMIN ou rôle privilégié
      if (requestedRole === 'ADMIN' || requestedRole === 'AGENT_TERRAIN') {
        await auditStore.record({
          acteurRole: 'VISITEUR',
          action: 'USER_REGISTER_FORBIDDEN_ROLE',
          entiteType: 'USER',
          resultat: 'REFUS',
          ipAddress,
          details: { requestedRole }
        });
        throw new AppError(403, 'Auto-attribution de rôle privilégié interdite', 'FORBIDDEN_ROLE');
      }

      const email = typeof input?.email === 'string' ? input.email.trim() : '';
      const password = typeof input?.password === 'string' ? input.password : '';
      const nom = typeof input?.nom === 'string' ? input.nom.trim() : '';

      if (!EMAIL_REGEX.test(email) || password.length < 8 || nom.length < 2) {
        throw new AppError(
          400,
          'Email valide, nom (>= 2 car.) et mot de passe (>= 8 car.) requis',
          'VALIDATION_ERROR'
        );
      }

      if (requestedRole && requestedRole !== 'AGRICULTEUR' && requestedRole !== 'CLIENT') {
        throw new AppError(400, 'Rôle invalide', 'VALIDATION_ERROR');
      }

      const role = requestedRole === 'CLIENT' ? 'CLIENT' : 'AGRICULTEUR';

      const existing = await userStore.findByEmail(email);
      if (existing) {
        throw new AppError(409, 'Un compte existe déjà avec cet email', 'EMAIL_CONFLICT');
      }

      const passwordHash = await hashPassword(password);
      const user = await userStore.create({
        email,
        passwordHash,
        nom,
        role,
        region: input.region || null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null
      });

      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'USER_REGISTERED',
        entiteType: 'USER',
        entiteId: user.id,
        resultat: 'SUCCES',
        ipAddress,
        details: { email: user.email, role: user.role }
      });

      const token = signJwt(
        { sub: user.id, role: user.role },
        config.jwtSecret,
        config.jwtExpiresInSeconds
      );

      return { user: toPublicUser(user), token };
    },

    async login(input, { ipAddress = null } = {}) {
      const email = typeof input?.email === 'string' ? input.email.trim() : '';
      const password = typeof input?.password === 'string' ? input.password : '';

      if (!email || !password) {
        throw new AppError(400, 'Email et mot de passe requis', 'VALIDATION_ERROR');
      }

      const user = await userStore.findByEmail(email);
      const passwordOk = user && user.is_active && (await verifyPassword(password, user.password_hash));

      if (!passwordOk) {
        await auditStore.record({
          acteurId: user?.id || null,
          acteurRole: user?.role || 'VISITEUR',
          action: 'AUTH_LOGIN_FAILED',
          entiteType: 'USER',
          entiteId: user?.id || null,
          resultat: 'ECHEC',
          ipAddress,
          details: { email }
        });
        throw new AppError(401, 'Identifiants invalides', 'INVALID_CREDENTIALS');
      }

      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'AUTH_LOGIN_SUCCESS',
        entiteType: 'USER',
        entiteId: user.id,
        resultat: 'SUCCES',
        ipAddress,
        details: { email: user.email }
      });

      const token = signJwt(
        { sub: user.id, role: user.role },
        config.jwtSecret,
        config.jwtExpiresInSeconds
      );

      return { user: toPublicUser(user), token };
    },

    async getProfile(userId) {
      const user = await userStore.findById(userId);
      if (!user || !user.is_active) {
        throw new AppError(401, 'Utilisateur introuvable ou inactif', 'UNAUTHORIZED');
      }
      return toPublicUser(user);
    },

    async updateProfile(userId, input, { ipAddress = null } = {}) {
      const existing = await userStore.findById(userId);
      if (!existing || !existing.is_active) {
        throw new AppError(401, 'Utilisateur introuvable ou inactif', 'UNAUTHORIZED');
      }
      const nom = input?.nom !== undefined ? String(input.nom).trim() : existing.nom;
      const region = input?.region !== undefined ? String(input.region).trim() || null : existing.region;
      if (!nom || nom.length < 2) {
        throw new AppError(400, 'Le nom doit contenir au moins 2 caractères', 'VALIDATION_ERROR');
      }
      const updated = await userStore.updateProfile(userId, { nom, region });
      await auditStore.record({
        acteurId: userId,
        acteurRole: existing.role,
        action: 'PROFILE_UPDATED',
        entiteType: 'USER',
        entiteId: userId,
        resultat: 'SUCCES',
        ipAddress,
        details: { nom, region }
      });
      return toPublicUser(updated);
    },

    async requestOtp(input, { ipAddress = null } = {}) {
      const telephone = normalizeSenegalPhone(input?.telephone);
      const purpose = typeof input?.purpose === 'string' && input.purpose.trim()
        ? input.purpose.trim().toUpperCase()
        : 'REGISTER';

      if (!telephone) {
        throw new AppError(400, 'Numéro de téléphone sénégalais invalide (+2217[05678]XXXXXXX)', 'INVALID_PHONE');
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const otpHash = hashOtpCode(code, config.jwtSecret);
      const expiresAt = new Date(Date.now() + OTP_TTL_MS);

      await userStore.createOtp({
        telephone,
        purpose,
        otpHash,
        expiresAt
      });

      await auditStore.record({
        acteurRole: 'VISITEUR',
        action: 'AUTH_OTP_REQUESTED',
        entiteType: 'AUTH_OTP',
        resultat: 'SUCCES',
        ipAddress,
        details: { telephone, purpose }
      });

      const response = {
        message: 'Si ce numéro est valide, un code de vérification a été envoyé.'
      };
      if (process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT)) {
        response.dev_otp = code;
      }
      return response;
    },

    async registerPhone(input, { ipAddress = null } = {}) {
      const requestedRole = input?.role;
      if (requestedRole === 'ADMIN' || requestedRole === 'AGENT_TERRAIN') {
        await auditStore.record({
          acteurRole: 'VISITEUR',
          action: 'USER_REGISTER_FORBIDDEN_ROLE',
          entiteType: 'USER',
          resultat: 'REFUS',
          ipAddress,
          details: { requestedRole, channel: 'PHONE' }
        });
        throw new AppError(403, 'Auto-attribution de rôle privilégié interdite', 'FORBIDDEN_ROLE');
      }

      const telephone = normalizeSenegalPhone(input?.telephone);
      const pin = typeof input?.pin === 'string' || typeof input?.pin === 'number' ? String(input.pin).trim() : '';
      const otpCode = typeof input?.otp_code === 'string' || typeof input?.otp_code === 'number'
        ? String(input.otp_code).trim()
        : '';
      const nom = typeof input?.nom === 'string' ? input.nom.trim() : '';

      if (!telephone) {
        throw new AppError(400, 'Numéro de téléphone sénégalais invalide (+2217[05678]XXXXXXX)', 'INVALID_PHONE');
      }
      if (!PIN_REGEX.test(pin)) {
        throw new AppError(400, 'Le code PIN doit contenir entre 4 et 6 chiffres', 'INVALID_PIN');
      }
      if (!/^\d{6}$/.test(otpCode)) {
        throw new AppError(400, 'Code OTP invalide (6 chiffres attendus)', 'INVALID_OTP');
      }
      if (nom.length < 2) {
        throw new AppError(400, 'Le nom doit contenir au moins 2 caractères', 'VALIDATION_ERROR');
      }
      if (requestedRole && requestedRole !== 'AGRICULTEUR' && requestedRole !== 'CLIENT') {
        throw new AppError(400, 'Rôle invalide', 'VALIDATION_ERROR');
      }

      const role = requestedRole === 'CLIENT' ? 'CLIENT' : 'AGRICULTEUR';

      const existing = await userStore.findByTelephone(telephone);
      if (existing) {
        throw new AppError(409, 'Un compte existe déjà avec ce numéro de téléphone', 'PHONE_CONFLICT');
      }

      const otpRecord = await userStore.findLatestOtp({ telephone, purpose: 'REGISTER' });
      if (!otpRecord) {
        throw new AppError(401, 'Code OTP introuvable ou expiré', 'INVALID_OTP');
      }
      if (new Date(otpRecord.expires_at).getTime() <= Date.now()) {
        throw new AppError(401, 'Code OTP expiré', 'OTP_EXPIRED');
      }
      if (otpRecord.attempts >= OTP_MAX_ATTEMPTS) {
        throw new AppError(429, 'Trop de tentatives OTP, veuillez demander un nouveau code', 'OTP_LOCKED');
      }

      const otpOk = verifyOtpHash(otpCode, otpRecord.otp_hash, config.jwtSecret);
      if (!otpOk) {
        await userStore.incrementOtpAttempts(otpRecord.id);
        throw new AppError(401, 'Code OTP invalide', 'INVALID_OTP');
      }

      await userStore.consumeOtp(otpRecord.id);

      const pinHash = await hashPassword(pin);
      const user = await userStore.create({
        email: null,
        passwordHash: null,
        telephone,
        telephoneVerifie: true,
        pinHash,
        nom,
        role,
        region: input?.region || null,
        latitude: input?.latitude ?? null,
        longitude: input?.longitude ?? null
      });

      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'USER_REGISTERED_PHONE',
        entiteType: 'USER',
        entiteId: user.id,
        resultat: 'SUCCES',
        ipAddress,
        details: { telephone: user.telephone, role: user.role }
      });

      const token = signJwt(
        { sub: user.id, role: user.role },
        config.jwtSecret,
        config.jwtExpiresInSeconds
      );

      return { user: toPublicUser(user), token };
    },

    async loginPhone(input, { ipAddress = null } = {}) {
      const telephone = normalizeSenegalPhone(input?.telephone);
      const pin = typeof input?.pin === 'string' || typeof input?.pin === 'number' ? String(input.pin).trim() : '';

      if (!telephone || !pin) {
        throw new AppError(400, 'Téléphone (+221) et code PIN requis', 'VALIDATION_ERROR');
      }

      const user = await userStore.findByTelephone(telephone);
      if (user && user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
        throw new AppError(
          429,
          'Compte temporairement verrouillé après trop de tentatives. Réessayez plus tard.',
          'ACCOUNT_LOCKED'
        );
      }

      const pinOk = Boolean(user && user.is_active && user.pin_hash && (await verifyPassword(pin, user.pin_hash)));
      if (!pinOk) {
        if (user) {
          const updated = await userStore.recordFailedLogin(user.id, {
            maxAttempts: LOGIN_MAX_FAILED_ATTEMPTS,
            lockMinutes: LOGIN_LOCK_MINUTES
          });
          if (updated && updated.locked_until && new Date(updated.locked_until).getTime() > Date.now()) {
            await auditStore.record({
              acteurId: user.id,
              acteurRole: user.role,
              action: 'AUTH_PHONE_LOCKED',
              entiteType: 'USER',
              entiteId: user.id,
              resultat: 'REFUS',
              ipAddress,
              details: { telephone }
            });
            throw new AppError(
              429,
              'Compte temporairement verrouillé après 5 tentatives échouées (15 minutes).',
              'ACCOUNT_LOCKED'
            );
          }
        }
        await auditStore.record({
          acteurId: user?.id || null,
          acteurRole: user?.role || 'VISITEUR',
          action: 'AUTH_LOGIN_PHONE_FAILED',
          entiteType: 'USER',
          entiteId: user?.id || null,
          resultat: 'ECHEC',
          ipAddress,
          details: { telephone }
        });
        throw new AppError(401, 'Numéro de téléphone ou PIN invalide', 'INVALID_CREDENTIALS');
      }

      if (user.failed_login_attempts > 0 || user.locked_until) {
        await userStore.resetFailedLogins(user.id);
      }

      await auditStore.record({
        acteurId: user.id,
        acteurRole: user.role,
        action: 'AUTH_LOGIN_PHONE_SUCCESS',
        entiteType: 'USER',
        entiteId: user.id,
        resultat: 'SUCCES',
        ipAddress,
        details: { telephone: user.telephone }
      });

      const token = signJwt(
        { sub: user.id, role: user.role },
        config.jwtSecret,
        config.jwtExpiresInSeconds
      );

      return { user: toPublicUser(user), token };
    }
  };
}
