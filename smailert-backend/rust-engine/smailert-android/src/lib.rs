// JNI exports for the Android companion app.
// Loaded via System.loadLibrary("smailert_android") in SmailertNative.java.
// no_mangle and extern "system" are required for JNI; they are audited below.
#![allow(unsafe_op_in_unsafe_fn)]

mod analysis;

use jni::JNIEnv;
use jni::objects::{JClass, JString};
use jni::sys::jstring;

fn jstring_to_str(env: &mut JNIEnv, s: &JString) -> String {
    env.get_string(s)
        .map(|js| js.into())
        .unwrap_or_default()
}

fn str_to_jstring(env: &mut JNIEnv, s: &str) -> jstring {
    env.new_string(s)
        .map(|js| js.into_raw())
        .unwrap_or(std::ptr::null_mut())
}

/// analyzeMessage(text, sender) → JSON {"verdict":"legit"|"suspicious"|"malicious","risk":0-100,"links":["..."],"signals":N}
#[unsafe(no_mangle)]
pub extern "system" fn Java_com_smailert_app_SmailertNative_analyzeMessage(
    mut env: JNIEnv,
    _class: JClass,
    text: JString,
    sender: JString,
) -> jstring {
    let text = jstring_to_str(&mut env, &text);
    let sender = jstring_to_str(&mut env, &sender);
    let result = analysis::analyze_message_json(&text, &sender);
    str_to_jstring(&mut env, &result)
}

/// extractUrls(text) → JSON ["url1", "url2", ...]
#[unsafe(no_mangle)]
pub extern "system" fn Java_com_smailert_app_SmailertNative_extractUrls(
    mut env: JNIEnv,
    _class: JClass,
    text: JString,
) -> jstring {
    let text = jstring_to_str(&mut env, &text);
    let result = analysis::extract_urls_json(&text);
    str_to_jstring(&mut env, &result)
}

/// classifyMessage(text, sender) → JSON (full classify result with scam patterns found)
#[unsafe(no_mangle)]
pub extern "system" fn Java_com_smailert_app_SmailertNative_classifyMessage(
    mut env: JNIEnv,
    _class: JClass,
    text: JString,
    sender: JString,
) -> jstring {
    let text = jstring_to_str(&mut env, &text);
    let sender = jstring_to_str(&mut env, &sender);
    let result = analysis::classify_json(&text, &sender);
    str_to_jstring(&mut env, &result)
}
