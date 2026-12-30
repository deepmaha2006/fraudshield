// signup.js: create an account.

(() => {
    const { $, post, bind } = SmAuth, signup = $('signup-form');
    const scene = SmScene.signup($('ap-scene'), signup);
    bind(signup, {
        scene, turnstile: SmTurnstile.mount($('turnstile-signup')), pictures: SmPictures.mount($('pictures-signup'), () => scene.human()),
        async send(data) {
            data.termsAccepted = data.termsAccepted === 'true';
            const r = await post('/register', data);
            scene.right();
            try { sessionStorage.setItem('sm-signed-up', JSON.stringify({ text: r.message, email: data.email })); } catch { /* the sign-in page then shows no note */ }
            setTimeout(() => location.assign('/login.html'), 900);
        },
    });
})();
