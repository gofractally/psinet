export const HOME_APP = "home";

/** `at`: this page's `location` (`https://www.<root>/`). */
export const signInForHome = (at: Pick<Location, "protocol" | "host">): string => {
    const root = at.host.slice(at.host.indexOf(".") + 1);
    return `${at.protocol}//supervisor.${root}/sign-in.html?${new URLSearchParams({ app: HOME_APP, path: "/", asked: "1" })}`;
};

// The invitation in Home prepares Vault after the name is chosen. Doing
// that before the provider runs would create a second unused one-time key.
export const signUpForHome = (at: Pick<Location, "protocol" | "host">): string => {
    const root = at.host.slice(at.host.indexOf(".") + 1);
    return `${at.protocol}//x-signup.${root}/?${new URLSearchParams({ app: HOME_APP, path: "/", next: "home/" })}`;
};
