import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanIsbn } from "../src/isbn.ts";

test("ISBN-13: checksum and notation", () => {
  assert.equal(cleanIsbn("ISBN-13: 978-0-306-40615-7"), "9780306406157");
  assert.equal(cleanIsbn("ISBN 978 83 65229 93 9"), "9788365229939");
  assert.equal(cleanIsbn("978–83–65229–93–9"), "9788365229939");
  assert.equal(cleanIsbn("9788365229933"), null);
  assert.equal(cleanIsbn("ISBN 978-83-7471-123-?"), null);
  assert.equal(cleanIsbn(9780306406157), null);
});

test("ISBN-10 is converted to 13 digits", () => {
  assert.equal(cleanIsbn("0-8044-2957-x"), "9780804429573");
  assert.equal(cleanIsbn("ISBN-10: 0-306-40615-2"), "9780306406157");
  assert.equal(cleanIsbn("0-8044-2957-5"), null);
});

test("other EAN-13 barcodes are not ISBNs", () => {
  // Correct checksums, but a Polish product code and an ISSN.
  assert.equal(cleanIsbn("5901234123457"), null);
  assert.equal(cleanIsbn("9771234567003"), null);
});
