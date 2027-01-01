/// <reference types="vite/client" />

declare module "*.graphql" {
    const artifact: import("../../../../../external/psio/js/src/pql-prepared").PqlArtifact;
    export default artifact;
}
