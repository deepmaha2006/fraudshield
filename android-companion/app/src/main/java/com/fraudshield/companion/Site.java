package com.fraudshield.companion;

import java.net.URI;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Rules without any Android code in them, so they can be tested on a computer. */
final class Site {
    private Site() { }

    /** True only for https pages of our own server. Looks at the parsed host, never at a prefix of the text. */
    static boolean isOwn(String server, String url) {
        if (url == null) return false;
        try {
            URI a = new URI(server), b = new URI(url.split("[?#]", 2)[0]);
            return "https".equalsIgnoreCase(b.getScheme()) && b.getUserInfo() == null && a.getHost() != null
                && a.getHost().equalsIgnoreCase(b.getHost()) && port(a) == port(b);
        } catch (Exception e) {
            return false;
        }
    }

    private static int port(URI u) { return u.getPort() == -1 ? 443 : u.getPort(); }

    private static final Pattern CODE = Pattern.compile(
        "(?i)(?:\\b(?:otp|pin|code|password|passcode|verification)\\b|ओटीपी|कोड)[^\\d]{0,40}(\\d[\\d -]{2,8}\\d)"
        + "|(?<![\\d.,₹])(\\d{4,8})(?=\\s+(?:is|hai)\\b[^.]{0,40}\\b(?:otp|pin|code|password)\\b)");
    /** Any address: https://…, or a bare name such as bit.ly/x or site.in/pay. */
    private static final Pattern LINK = Pattern.compile("(?i)\\b(?:h(?:tt|xx)ps?://\\S+|(?:[a-z0-9-]+\\.)+[a-z]{2,24}(?:/\\S*)?)");

    static boolean hasLink(String body) { return LINK.matcher(body).find(); }

    /** A plain one-time code without a link. It stays on the phone. */
    static boolean isCodeOnly(String body) { return CODE.matcher(body).find() && !hasLink(body); }

    /** The same message always gives the same key, so that it is sent once, however the app learned of it. */
    static String key(String sender, String body) { return Integer.toHexString(sender.hashCode()) + Integer.toHexString(body.trim().hashCode()); }

    /** Blanks out one-time codes, so that the digits never leave the phone. */
    static String hideCodes(String body) {
        Matcher m = CODE.matcher(body);
        StringBuilder out = new StringBuilder(body);
        while (m.find()) {
            int g = m.group(1) != null ? 1 : 2;
            for (int i = m.start(g); i < m.end(g); i++) if (Character.isDigit(out.charAt(i))) out.setCharAt(i, '•');
        }
        return out.toString();
    }
}
