package com.smailert.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class SiteTest {
    private static final String S = "https://smailert-detects.vercel.app";

    @Test public void onlyOurOwnPagesOpenInTheApp() {
        assertTrue(Site.isOwn(S, S + "/dashboard.html?x=1#top"));
        assertTrue(Site.isOwn(S, "https://SMAILERT-detects.vercel.app:443/"));
        for (String bad : new String[] {null, "", "about:blank", "http://smailert-detects.vercel.app/", S + ".evil.example/", S + "@evil.example/",
            "https://evil.example/?" + S, "https://user@smailert-detects.vercel.app/", "javascript:alert(1)", S + ":8443/", "file:///sdcard/a.html"})
            assertFalse(String.valueOf(bad), Site.isOwn(S, bad));
    }

    @Test public void plainCodesStayOnThePhone() {
        for (String m : new String[] {"Your OTP is 482913. Do not share it.", "482913 is your verification code", "Your ओटीपी 4829 है", "Password: 77123-4"})
            assertTrue(m, Site.isCodeOnly(m));
        for (String m : new String[] {"Your OTP is 482913, confirm at https://a.example/x", "OTP 482913 enter on bit.ly/x1", "Account blocked. Share OTP now with our officer", "Pay ₹4500 by 5 pm"})
            assertFalse(m, Site.isCodeOnly(m));
    }

    @Test public void aMessageHasOneKey() {
        assertEquals(Site.key("VM-BANK", "Hello"), Site.key("VM-BANK", " Hello\n"));
        assertFalse(Site.key("VM-BANK", "Hello").equals(Site.key("VM-BANC", "Hello")));
    }

    @Test public void codesAreHiddenBeforeSending() {
        assertEquals("OTP ••••••, confirm at https://a.example/9999", Site.hideCodes("OTP 482913, confirm at https://a.example/9999"));
        assertEquals("•••••• is your OTP. Go to a.example", Site.hideCodes("482913 is your OTP. Go to a.example"));
        assertEquals("Pay Rs 4500 now", Site.hideCodes("Pay Rs 4500 now"));
    }

    @Test public void onlyOurOwnButtonsStartASignInInTheBrowser() {
        assertEquals("google", Site.socialStart(S, S + "/api/auth/google/start"));
        for (String no : new String[] {S + "/api/auth/google/callback", S + "/api/auth/other/start", "https://evil.example/api/auth/google/start", S + "/x/api/auth/google/start", S})
            assertEquals(no, null, Site.socialStart(S, no));
        assertEquals("ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0", Site.hash("abc")); // the known SHA-256 of "abc"
        assertTrue(Site.newSecret().matches("[\\w-]{43}"));
    }
}
