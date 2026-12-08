# Monster Signup Page

Sign-up pages these days are boring, so I made the web fun again.

A sign-up page with a bouncer: a fluffy monster that guards your password and has a temper.

**[Live demo](https://kodadev123.github.io/Monster-Signup-Page/)** · sound on 🔊

https://github.com/Kodadev123/Monster-Signup-Page/raw/main/video/house-studio-demo-45s-4k.mp4

## What it does

- The monster hums, music notes float from its head, and its eyes follow your cursor
- It covers its eyes while you type your password
- The Sign up button is chained shut until the email and password are both valid
- Wrong tries make it angrier: it gnashes, growls, goes red and shakes, and the room turns red
- On the 4th wrong try it catches fire 🔥, and on the 7th it burns the form down and locks you out for 10 seconds
- Get it right and the chains drop, the monster claps 👏, and the form fades away

Password rules: at least 8 characters, with an uppercase letter, a lowercase letter, a number and a symbol.

## Add it to your website

### Option 1: embed it (easiest)

Paste this where you want the sign-up page:

```html
<iframe src="https://kodadev123.github.io/Monster-Signup-Page/"
        title="Sign up" allow="autoplay"
        style="width:100%;height:720px;border:0"></iframe>
```

To find out when someone signs up, listen for the success message:

```html
<script>
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'monster-signup:success') {
      console.log('New sign-up:', e.data.email);
      // send them somewhere: window.location.href = '/welcome';
    }
  });
</script>
```

A full working example is in [`embed-example.html`](embed-example.html).

### Option 2: host the file yourself

1. Download [`index.html`](index.html). It's one self-contained file with all images, sounds and music inside, so there's nothing to install.
2. Put it on your site (for example as `/signup.html`).
3. Connect it to your backend by adding this script just before `</body>`:

```html
<script>
  window.MonsterSignup = {
    onSignup: (email, password) => {
      fetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
    }
  };
</script>
```

The page also fires a `monster-signup:success` event on `window` with `{ email }` in `event.detail`.

### Customise the text

Open `index.html` and search for these to change them:

- `Sign up` and `Welcome to House Studio` for the title and subtitle
- `Create a password` for the password placeholder
- `You’re in` and `Your sessions are loaded in the booth` for the success message

## Built with

Vanilla HTML, CSS and JavaScript, with no frameworks or libraries:

- SVG for the monster and the chains
- Canvas for the fire and smoke
- Web Audio API for the music and sound effects

## Folders

| Path | What's in it |
| --- | --- |
| `index.html` | The final page |
| `embed-example.html` | How to embed it on another site |
| `versions/` | Earlier iterations, from the first bouncer to the final one |
| `src/` | Early source files |
| `audio/` | Music track |
| `video/` | 45-second demo in 4K and 8K |

## Credits

Made by [@Kodadev123](https://github.com/Kodadev123).

Music: *Sophisticated Lady* and *Caravan* (Duke Ellington). These recordings belong to their copyright holders and are not covered by this repository's license. Replace them with your own music before using this commercially.

## License

The code is released under the MIT License. See [LICENSE](LICENSE).
