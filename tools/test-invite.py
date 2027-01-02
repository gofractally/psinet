"""What Invite's package sends when it is installed is held to the exact actions:
its own start, the word that makes the app public, the listing."""
import json
import runpy
import shutil
import tempfile
import unittest
from pathlib import Path
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
LISTING = dict(folder="/site", name="Invite", line="a line", category="social")
START = dict(sender="invite", service="invite", method="init", data={})
PUBLIC = dict(sender="invite", service="http", method="setPublic", data={"isPublic": True})
LISTED = dict(sender="invite", service="appstore", method="listIfReady", data=LISTING)
MEMBERS = ("service/invite.wasm", "service/invite/1.wasm", "site/invite/client/client-plugin.wasm.br",
           "site/invite/site/index.html.br", "site/invite/site/join.html.br", "site/invite/site/guest.js.br",
           "site/invite/site/sponsor.js.br", "site/invite/site/membership/contract.md.br")


class Install(unittest.TestCase):
    def setUp(self):
        self.folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.folder)
        self.verify = runpy.run_path(str(HERE/"invite.py"))["verify"]

    def package(self, install, boot):
        with ZipFile(self.folder/"PsinetInvite.psi", "w") as z:
            z.writestr("meta.json", json.dumps(dict(name="PsinetInvite", services=["invite", "invite+1"])))
            z.writestr("service/invite.json", json.dumps(dict(server="invite+1")))
            for name in MEMBERS:
                z.writestr(name, b"")
            z.writestr("script/postinstall.json", json.dumps(install))
            z.writestr("script/postboot.json", json.dumps(boot))
        return self.folder

    def refused(self, install, boot, words):
        with self.assertRaises(SystemExit) as said:
            self.verify(self.package(install, boot))
        self.assertIn(words, str(said.exception))

    def test_start_then_public_then_listing_is_taken(self):
        self.verify(self.package([START, PUBLIC, LISTED], [LISTED]))

    def test_a_package_that_does_not_make_the_app_public_is_refused(self):
        self.refused([START, LISTED], [LISTED], "wrong Invite install sequence")

    def test_another_order_is_refused(self):
        self.refused([PUBLIC, START, LISTED], [LISTED], "wrong Invite install sequence")
        self.refused([START, LISTED, PUBLIC], [LISTED], "wrong Invite install sequence")

    def test_another_sender_or_service_is_refused(self):
        self.refused([START, dict(PUBLIC, sender="root"), LISTED], [LISTED], "wrong Invite install sequence")
        self.refused([START, dict(PUBLIC, service="invite"), LISTED], [LISTED], "wrong Invite install sequence")
        self.refused([dict(START, sender="root"), PUBLIC, LISTED], [LISTED], "wrong Invite install sequence")

    def test_public_said_false_or_with_more_is_refused(self):
        self.refused([START, dict(PUBLIC, data={"isPublic": False}), LISTED], [LISTED],
                     "does not make the app public")
        self.refused([START, dict(PUBLIC, data={"isPublic": True, "more": 1}), LISTED], [LISTED],
                     "does not make the app public")

    def test_a_start_with_arguments_is_refused(self):
        self.refused([dict(START, data={"x": 1}), PUBLIC, LISTED], [LISTED], "start takes nothing")

    def test_another_listing_is_refused(self):
        other = dict(LISTED, data=dict(LISTING, name="Other"))
        self.refused([START, PUBLIC, other], [other], "wrong app listing")

    def test_the_boot_sends_the_listing_only(self):
        self.refused([START, PUBLIC, LISTED], [PUBLIC, LISTED], "wrong Invite boot sequence")
        self.refused([START, PUBLIC, LISTED], [], "wrong Invite boot sequence")


if __name__ == "__main__":
    unittest.main()
