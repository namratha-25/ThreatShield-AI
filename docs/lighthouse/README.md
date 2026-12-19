# Lighthouse accessibility reports (R5 check 3)

Accessibility category, mobile emulation (412 x 823, touch, mobile user agent), Chrome headless, on a test
server (backend on port 8100 with its own database, frontend on 5183). Logged in as the demo citizen
(Threat Scanner, after a scan result is shown) and the demo investigator (Defense case list).

| Page | Light | Dark |
| --- | --- | --- |
| Login | 100 | 100 |
| Threat Scanner (with a result) | 100 | 100 |
| Defense case list | 100 | 100 |

Files: `<page>-light.html|json` and `<page>-dark.html|json`. Open the `.html` in a browser.
The reports are Lighthouse "snapshot" runs of the page as the person sees it after sign-in, because a normal
Lighthouse run reloads the page and loses the signed-in state.
