import { describe, expect, it } from "vitest";
import { networkIdentity } from "./network-identity";
import defaults from "./network-brand.json";
import { cleanMeta, personalise } from "./sw-core";

describe("the network shown in Home and at installation", () => {
    it("starts from the boot identity before a chain reply and when the profile is absent", () => {
        const first = networkIdentity(undefined, {});
        expect(first).toMatchObject({ name: defaults.name, logo: "/psinet.png", bundled: true });
        expect(networkIdentity(defaults.network, {})).toEqual(first);
    });
    it("does not put the original letters or colour on a different network or image", () => {
        expect(networkIdentity("other", {})).toMatchObject({ name: "other", wordmark: false });
        expect(networkIdentity(undefined, { name: "Other" })).toMatchObject({ name: "Other", wordmark: false });
        const logo = "data:image/png;base64,iVBORw0KGgo=";
        expect(networkIdentity(defaults.network, { name: defaults.name, logo })).toMatchObject({ logo, bundled: false, wordmark: false });
        const meta = cleanMeta({ name: "Other", icon: logo });
        expect(personalise({}, meta)).toMatchObject({ name: "Other", short_name: "Other", icons: [{ src: logo }] });
        for (const icon of ["https://other.invalid/logo.png", "data:image/svg+xml;base64,AAAA", logo + "a".repeat(45000)]) expect(cleanMeta({ icon })).toEqual({});
    });
});
