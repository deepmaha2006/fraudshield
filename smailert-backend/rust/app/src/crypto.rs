use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use base64ct::{Base64, Base64UrlUnpadded, Encoding};
use rand::RngCore;
use sha2::{Digest, Sha256};

const TAG_LEN: usize = 16;
const IV_LEN: usize = 12;

/// SHA-256 of `s`, returned as 64 lowercase hex digits.
pub fn sha256_hex(s: &str) -> String {
    hex::encode(Sha256::digest(s.as_bytes()))
}

/// Cryptographically-secure random token, base64url-no-pad encoded.
/// 32 bytes → 43-char string; 24 bytes → 32-char string.
pub fn random_token(bytes: usize) -> String {
    let mut buf = vec![0u8; bytes];
    rand::thread_rng().fill_bytes(&mut buf);
    Base64UrlUnpadded::encode_string(&buf)
}

/// Verify a bcrypt hash produced by Node.js `bcryptjs`.
pub fn bcrypt_verify(password: &str, hash: &str) -> bool {
    bcrypt::verify(password, hash).unwrap_or(false)
}

/// Hash a password with bcrypt at cost 12.
pub fn bcrypt_hash(password: &str) -> Result<String, bcrypt::BcryptError> {
    bcrypt::hash(password, 12)
}

/// AES-256-GCM encryption — wire-compatible with Node.js:
/// `crypto.createCipheriv('aes-256-gcm', key, iv)`.
/// Output format: `"v1:<iv_b64>:<tag_b64>:<ciphertext_b64>"` (standard base64).
pub fn encrypt(plain: &str, key_hex: &str) -> Result<String, EncryptError> {
    let key_bytes = hex::decode(key_hex).map_err(|_| EncryptError::BadKey)?;
    if key_bytes.len() != 32 {
        return Err(EncryptError::BadKey);
    }
    let cipher = Aes256Gcm::new_from_slice(&key_bytes).map_err(|_| EncryptError::BadKey)?;
    let mut iv = [0u8; IV_LEN];
    rand::thread_rng().fill_bytes(&mut iv);
    let nonce = Nonce::from_slice(&iv);
    let mut out = cipher
        .encrypt(nonce, plain.as_bytes())
        .map_err(|_| EncryptError::Cipher)?;
    // aes-gcm appends the 16-byte tag at the end of ciphertext
    let tag = out.split_off(out.len() - TAG_LEN);
    Ok(format!(
        "v1:{}:{}:{}",
        Base64::encode_string(&iv),
        Base64::encode_string(&tag),
        Base64::encode_string(&out),
    ))
}

/// AES-256-GCM decryption — wire-compatible with Node.js.
pub fn decrypt(blob: &str, key_hex: &str) -> Result<String, EncryptError> {
    let parts: Vec<&str> = blob.splitn(4, ':').collect();
    if parts.len() != 4 || parts[0] != "v1" {
        return Err(EncryptError::BadFormat);
    }
    let key_bytes = hex::decode(key_hex).map_err(|_| EncryptError::BadKey)?;
    if key_bytes.len() != 32 {
        return Err(EncryptError::BadKey);
    }
    let iv = Base64::decode_vec(parts[1]).map_err(|_| EncryptError::BadFormat)?;
    let tag = Base64::decode_vec(parts[2]).map_err(|_| EncryptError::BadFormat)?;
    let mut data = Base64::decode_vec(parts[3]).map_err(|_| EncryptError::BadFormat)?;
    if iv.len() != IV_LEN || tag.len() != TAG_LEN {
        return Err(EncryptError::BadFormat);
    }
    // Reconstitute ciphertext + tag as aes-gcm expects
    data.extend_from_slice(&tag);
    let cipher = Aes256Gcm::new_from_slice(&key_bytes).map_err(|_| EncryptError::BadKey)?;
    let nonce = Nonce::from_slice(&iv);
    let plain = cipher
        .decrypt(nonce, data.as_ref())
        .map_err(|_| EncryptError::Cipher)?;
    String::from_utf8(plain).map_err(|_| EncryptError::BadFormat)
}

#[derive(Debug)]
pub enum EncryptError {
    BadKey,
    BadFormat,
    Cipher,
}

impl std::fmt::Display for EncryptError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::BadKey => write!(f, "Invalid DATA_ENCRYPTION_KEY"),
            Self::BadFormat => write!(f, "Malformed secret format"),
            Self::Cipher => write!(f, "Decryption failed — wrong key or corrupt data"),
        }
    }
}
