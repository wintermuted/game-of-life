// Each line ending in "// flagged" must be reported; no other line may be.
export default (class { // flagged
  member = 1; // flagged
  method(): void {} // flagged
  set writeOnly(value: number) {} // flagged
  private hidden = 2;
});
