import { TestEnum, TestMessage } from "./empty-repeated";

describe("empty-repeated", () => {
  it("writes the encoded field tags of explicitly empty lists to field 20000", () => {
    const message = TestMessage.fromPartial({ numbers: [], metadata: {}, enums: [], projectManager: [] });

    // Field 20000 (wire type 2), followed by the packed tags for fields 1, 3 and 4.
    expect(TestMessage.encode(message).finish()).toEqual(new Uint8Array([0x82, 0xe2, 0x09, 3, 10, 26, 34]));
  });

  it("does not mark omitted lists or non-empty lists as explicitly empty", () => {
    const omitted = TestMessage.fromPartial({});
    expect(omitted.numbers).toBeUndefined();
    expect(omitted.enums).toBeUndefined();
    expect(omitted.projectManager).toBeUndefined();
    expect(TestMessage.encode(omitted).finish()).toEqual(new Uint8Array());

    const message = TestMessage.fromPartial({
      numbers: [1],
      metadata: { a: "b" },
      enums: [TestEnum.ONE],
      projectManager: ["a"],
    });
    const buffer = TestMessage.encode(message).finish();
    expect(Buffer.from(buffer).includes(Buffer.from([0x82, 0xe2, 0x09]))).toBe(false);
    expect(TestMessage.decode(buffer)).toEqual(message);
  });
});
