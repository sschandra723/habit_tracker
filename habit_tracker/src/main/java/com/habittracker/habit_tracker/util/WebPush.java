package com.habittracker.habit_tracker.util;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.ByteArrayOutputStream;
import java.math.BigInteger;
import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.AlgorithmParameters;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPrivateKeySpec;
import java.security.spec.ECPublicKeySpec;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;

/**
 * What a browser's notification service asks for, using only what Java comes with.
 *
 * A message is locked so that only the browser it's meant for can read it (RFC 8291), and signed so
 * that the service knows which server it came from (RFC 8292).
 */
public final class WebPush {

    private static final int RECORD_SIZE = 4096;
    private static final SecureRandom RANDOM = new SecureRandom();

    private WebPush() {}

    public static String encode(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static byte[] decode(String text) {
        return Base64.getUrlDecoder().decode(text.replace("=", ""));
    }

    // ── Keys ─────────────────────────────────────────────────────────────────

    public static KeyPair newKeys() {
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
            generator.initialize(new ECGenParameterSpec("secp256r1"), RANDOM);
            return generator.generateKeyPair();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    /** The 65 bytes browsers use for a public key: 4, then x and y. */
    public static byte[] publicBytes(ECPublicKey key) {
        return join(new byte[]{4}, fixed(key.getW().getAffineX()), fixed(key.getW().getAffineY()));
    }

    public static byte[] privateBytes(ECPrivateKey key) {
        return fixed(key.getS());
    }

    /** @throws GeneralSecurityException if that isn't a key a browser would send */
    public static KeyPair keysFrom(byte[] publicKey, byte[] privateKey) throws GeneralSecurityException {
        KeyFactory factory = KeyFactory.getInstance("EC");
        return new KeyPair(publicKey(publicKey), factory.generatePrivate(new ECPrivateKeySpec(new BigInteger(1, privateKey), curve())));
    }

    private static ECPublicKey publicKey(byte[] bytes) throws GeneralSecurityException {
        if (bytes.length != 65 || bytes[0] != 4) throw new GeneralSecurityException("Not a public key");
        ECPoint point = new ECPoint(new BigInteger(1, Arrays.copyOfRange(bytes, 1, 33)), new BigInteger(1, Arrays.copyOfRange(bytes, 33, 65)));
        return (ECPublicKey) KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(point, curve()));
    }

    private static ECParameterSpec curve() throws GeneralSecurityException {
        AlgorithmParameters parameters = AlgorithmParameters.getInstance("EC");
        parameters.init(new ECGenParameterSpec("secp256r1"));
        return parameters.getParameterSpec(ECParameterSpec.class);
    }

    private static byte[] fixed(BigInteger number) {
        byte[] bytes = number.toByteArray();
        byte[] result = new byte[32];
        int from = Math.max(0, bytes.length - 32);
        System.arraycopy(bytes, from, result, 32 - (bytes.length - from), bytes.length - from);
        return result;
    }

    // ── Locking a message ────────────────────────────────────────────────────

    /** @param browserKey and browserSecret "p256dh" and "auth" from the browser's subscription */
    public static byte[] lock(byte[] message, byte[] browserKey, byte[] browserSecret) throws GeneralSecurityException {
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        return lock(message, browserKey, browserSecret, newKeys(), salt);
    }

    static byte[] lock(byte[] message, byte[] browserKey, byte[] browserSecret, KeyPair ours, byte[] salt) throws GeneralSecurityException {
        byte[] ourKey = publicBytes((ECPublicKey) ours.getPublic());
        byte[] shared = agree(ours.getPrivate(), publicKey(browserKey));

        byte[] input = hmac(hmac(browserSecret, shared), join(ascii("WebPush: info\0"), browserKey, ourKey, new byte[]{1}));
        byte[] base = hmac(salt, input);
        byte[] key = Arrays.copyOf(hmac(base, ascii("Content-Encoding: aes128gcm\0\1")), 16);
        byte[] nonce = Arrays.copyOf(hmac(base, ascii("Content-Encoding: nonce\0\1")), 12);

        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
        byte[] locked = cipher.doFinal(join(message, new byte[]{2})); // 2 marks the last part, and there's only one
        byte[] size = ByteBuffer.allocate(4).putInt(RECORD_SIZE).array();
        return join(salt, size, new byte[]{(byte) ourKey.length}, ourKey, locked);
    }

    private static byte[] agree(PrivateKey ours, ECPublicKey theirs) throws GeneralSecurityException {
        KeyAgreement agreement = KeyAgreement.getInstance("ECDH");
        agreement.init(ours);
        agreement.doPhase(theirs, true);
        return agreement.generateSecret();
    }

    private static byte[] hmac(byte[] key, byte[] data) throws GeneralSecurityException {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        return mac.doFinal(data);
    }

    // ── Saying who sent it ───────────────────────────────────────────────────

    /** The Authorization header for a message to this address. @param contact where the service can complain, a mailto: or https: address */
    public static String signature(URI endpoint, String contact, KeyPair keys, Instant expires) throws GeneralSecurityException {
        String service = endpoint.getScheme() + "://" + endpoint.getAuthority();
        String claims = "{\"aud\":\"%s\",\"exp\":%d,\"sub\":\"%s\"}".formatted(service, expires.getEpochSecond(), contact);
        String signed = encode(ascii("{\"typ\":\"JWT\",\"alg\":\"ES256\"}")) + "." + encode(ascii(claims));
        Signature signer = Signature.getInstance("SHA256withECDSAinP1363Format");
        signer.initSign(keys.getPrivate());
        signer.update(ascii(signed));
        return "vapid t=" + signed + "." + encode(signer.sign()) + ", k=" + encode(publicBytes((ECPublicKey) keys.getPublic()));
    }

    private static byte[] ascii(String text) {
        return text.getBytes(StandardCharsets.US_ASCII);
    }

    private static byte[] join(byte[]... parts) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (byte[] part : parts) out.writeBytes(part);
        return out.toByteArray();
    }
}
