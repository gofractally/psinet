// The original ABI's checker-list extern still has short identifiers.
// Link exactly the module shipped at the new guest pin. No extern or
// compiler flag changes, and no rewriting or truncating claim hashes.
{
  const readText = key => new TextDecoder().decode(sources.get(key));
  const output = (key, s) => sources.set(key, new TextEncoder().encode(s));
  const lib = "rust/psibase/src/lib.rs", checker = "rust/psibase/src/checkers.rs";
  sources.set("rust/psibase/src/checker_list_at_pin.rs", new Uint8Array(
    git("cat-file", "blob", config.psibase + ":rust/psibase_checker_list/src/lib.rs")));
  output(lib, readText(lib) + "\nmod checker_list_at_pin;\n");
  output(checker,readText(checker).replaceAll("psibase_checker_list::","crate::checker_list_at_pin::"));
}
