#!/usr/bin/env python3
# Holds the package Fuel to what a chain would need of it, WITHOUT A CHAIN:
# it reads the file and psinet's tree, and nothing else.
#
#   python3 -I tools/test-fuel-package.py [<Fuel.psi>]
#
# (Without a file: out/packages/Fuel.psi, which tools/package.sh makes.)
#
# WHAT IT HOLDS, each a line it prints:
#
#   THE LISTING. The store lists an app when the app's own account sends
#   `appstore.listIfReady` with a folder of its files that holds the
#   listing (packages/user/AppStore/STORE.md of the pin, "A package that
#   lists itself"). So: the package's postinstall AND its postboot each
#   hold exactly one such action, sent as `fuel`, to `appstore`, with the
#   folder `/site/listing`; its three words are the words of psinet's
#   fuel/listing/profile.json (`name`; `summary` as the line; `category`,
#   one of the store's); the package carries the listing's files at
#   site/fuel/listing/ (profile.json, appstore/listing.md, the icon); and
#   the package names AppStore among what it needs, without which an
#   install would refuse the action.
#
#   THE BILLING ACTION. The postinstall still tells Transact that `fuel`
#   bills, and it does so before the listing.
#
#   THE PAGE. The package carries the page's document
#   (site/fuel/index.html), the list of its files that never change
#   (site/fuel/_immutable.txt) and every file that list names; and the
#   two modules (the client plugin, the terminal view).
#
# A member is looked for under its name and under <name>.br (a file a
# package carries compressed). Use the build's brotli command for the
# three packaged assets checked against the UI and its source.
#
# WHAT IT DOES NOT SHOW: that the store, on a chain, lists the app. That
# takes a chain.
#
# Run with -I: nothing beside this file is loaded.
import json
import os
import subprocess
import sys
import zipfile

HERE = os.path.dirname(os.path.realpath(__file__))
TOP = os.path.dirname(HERE)
ACCOUNT = "fuel"
STORE = "appstore"
# The store's categories (packages/user/AppStore/service/src/lib.rs of the pin).
CATEGORIES = ["games", "productivity", "money", "social", "tools", "media", "developer",
              "network"]

failed = []


def hold(ok, text):
    print("%s  %s" % ("ok   " if ok else "WRONG", text))
    if not ok:
        failed.append(text)


def main(args):
    if len(args) > 1:
        sys.exit("usage: python3 -I tools/test-fuel-package.py [<Fuel.psi>]")
    path = args[0] if args else os.path.join(TOP, "out", "packages", "Fuel.psi")
    try:
        package = zipfile.ZipFile(path)
    except (OSError, zipfile.BadZipFile) as e:
        sys.exit("test-fuel-package: %s is not a package file (%s)" % (path, e))
    names = package.namelist()

    def carries(name):
        return name in names or name + ".br" in names

    def content(name):
        if name in names:
            return package.read(name)
        if name + ".br" in names:
            return subprocess.run(["brotli", "-dc"], input=package.read(name + ".br"),
                                  stdout=subprocess.PIPE, check=True).stdout
        return b""

    def script(name):
        return json.loads(package.read(name)) if name in names else []

    with open(os.path.join(TOP, "fuel", "listing", "profile.json"), encoding="utf-8") as f:
        profile = json.load(f)
    wanted = {"folder": "/site/listing", "name": profile["name"], "line": profile["summary"],
              "category": profile["category"]}
    hold(profile["category"] in CATEGORIES,
         "fuel/listing/profile.json: the category '%s' is one of the store's" % profile["category"])
    hold(0 < len(profile["name"].encode()) <= 40 and len(profile["summary"].encode()) <= 100,
         "fuel/listing/profile.json: the name is 1 to 40 bytes, the summary at most 100")

    meta = json.loads(package.read("meta.json"))
    hold(meta.get("name") == "Fuel" and ACCOUNT in meta.get("accounts", []),
         "the package is Fuel and makes the account %s" % ACCOUNT)
    hold("AppStore" in [d.get("name") for d in meta.get("depends", [])],
         "the package names AppStore among what it needs")

    for name in ("script/postinstall.json", "script/postboot.json"):
        listing = [a for a in script(name)
                   if a.get("service") == STORE and a.get("method", "").lower() == "listifready"]
        hold(len(listing) == 1, "%s holds one appstore.listIfReady (it holds %d)"
             % (name, len(listing)))
        for action in listing:
            hold(action.get("sender") == ACCOUNT,
                 "%s: the listing is sent as %s (it is sent as %s)"
                 % (name, ACCOUNT, action.get("sender")))
            hold(action.get("data") == wanted,
                 "%s: the folder is /site/listing and the three words are profile.json's"
                 % name)

    install = script("script/postinstall.json")
    bills = [i for i, a in enumerate(install)
             if a.get("sender") == "transact" and a.get("service") == "transact"
             and a.get("method", "").lower() == "setbillingservice"
             and a.get("data") == {"service": ACCOUNT}]
    limits = [a for a in install if a.get("method", "").lower() == "prooflimit"]
    hold(len(limits) == 1 and limits[0].get("sender") == limits[0].get("service") == ACCOUNT
         and limits[0].get("data") == {}, "only Fuel applies the fixed proof limit on upgrade")
    lists = [i for i, a in enumerate(install) if a.get("service") == STORE]
    hold(len(bills) == 1 and (not lists or bills[0] < lists[0]),
         "script/postinstall.json tells Transact that %s bills, before the listing" % ACCOUNT)

    site = "site/%s/" % ACCOUNT
    for file in ("listing/profile.json", "listing/appstore/listing.md",
                 "listing/appstore/img/icon.svg"):
        hold(carries(site + file), "the package carries %s%s" % (site, file))
    icon = "listing/appstore/img/icon.svg"
    with open(os.path.join(TOP, ACCOUNT, icon), "rb") as f:
        hold(content(site + icon) == f.read(), "the Store has Fuel's current pump artwork")
    hold(profile["name"] == "Fuel" and json.loads(content(site + "listing/profile.json")) == profile,
         "the published app is called Fuel and matches its source profile")
    html = content(site + "index.html")
    hold(b"<title>Fuel</title>" in html and b'rel="icon"' in html
         and ('href="/' + icon + '"').encode() in html,
         "the standalone Fuel page uses the Store icon as its favicon")
    for file in ("client/client-plugin.wasm", "cli/cli.wasm"):
        hold(carries(site + file), "the package carries %s%s" % (site, file))
    hold(carries(site + "index.html"), "the package carries the page's document, %sindex.html" % site)
    if site + "_immutable.txt" in names:
        kept = [line for line in package.read(site + "_immutable.txt").decode().split("\n") if line]
        absent = [line for line in kept if not carries(site + line)]
        hold(bool(kept) and not absent,
             "the package carries each of the %d files %s_immutable.txt names%s"
             % (len(kept), site, "" if not absent else " (not: %s)" % ", ".join(absent)))
    else:
        hold(False, "the package carries %s_immutable.txt, as it is" % site)

    if failed:
        print("test-fuel-package: %d WRONG of %s" % (len(failed), path))
        sys.exit(1)
    print("test-fuel-package: all held of %s" % path)


if __name__ == "__main__":
    main(sys.argv[1:])
