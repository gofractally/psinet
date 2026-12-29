# Psinet landing page

The static pages and tests come from `packages/user/Www` at gofractally/psibase
`7738fe63875c121f9899c05c83f4b60682fb3d5d`. Psinet uses the existing Files
handler. The historical optional service, plugin, CLI and their network creation
actions are excluded. This site has no contract or sign-in session. Its cookie
only selects presentation. Home and Supervisor handle account access.

Run `python3 -I tools/landing.py` from the Psinet root after preparing the page
tree. The build registers the workspace in a temporary copy of the pinned
offline kit, runs the tests and produces `out/packages/Www.psi`. It uses Home's
brand and icon, omits the old warm list, bundles the preferences script and
directs featured links to apps in this network. The page policy checks hashes
of the inline scripts. The content is served from the public www account.

During boot the package makes its own page public. Psinet selects www with
`http.setFrontPage` after the packages are installed. The Home origin is
unchanged. Selecting home again restores the base redirect without deleting
either site.
