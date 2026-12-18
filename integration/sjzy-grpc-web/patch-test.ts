import { BinaryWriter } from "@bufbuild/protobuf/wire";
import { PatchRequest, PatchService, PatchServiceClientImpl, PatchServiceDesc, PatchServiceUpdateDesc, State } from "./patch";

describe("SJZY grpc-web generation", () => {
  it("applies requested zero defaults recursively, while leaving omitted fields unset", () => {
    expect(PatchRequest.fromPartial({}).itemCount).toBeUndefined();
    expect(PatchRequest.fromPartial({}).itemId).toBeUndefined();

    const message = PatchRequest.fromPartial({ nestedChild: {}, childList: [{}], childrenByKey: { a: {} } }, {
      defaultZeroFields: ["itemCount", "itemId"],
    });

    expect(message.itemCount).toBe(0);
    expect(message.itemId).toBe("0");
    expect(message.nestedChild).toMatchObject({ itemCount: 0, itemId: "0" });
    expect(message.childList).toEqual([expect.objectContaining({ itemCount: 0, itemId: "0" })]);
    expect(message.childrenByKey?.a).toMatchObject({ itemCount: 0, itemId: "0" });
  });

  it("treats decoded optional enum zero as unset and preserves a non-zero value", () => {
    expect(PatchRequest.decode(new BinaryWriter().uint32(24).int32(0).finish()).state).toBeUndefined();
    expect(PatchRequest.decode(new BinaryWriter().uint32(24).int32(1).finish()).state).toBe(State.STATE_ACTIVE);
  });

  it("retains original proto field names recursively and converts Date to a timestamp", () => {
    const raw = PatchRequest.toRawObject({
      pascalName: "name",
      nestedChild: { itemId: "42" },
      childList: [{ itemCount: 0 }],
      childrenByKey: { a: { itemCount: 7 } },
      startTime: new Date(1000),
    });
    expect(raw).toEqual({
      PascalName: "name",
      nested_child: { item_id: "42" },
      child_list: [{ item_count: 0 }],
      children_by_key: { a: { item_count: 7 } },
      start_time: { seconds: "1", nanos: 0 },
    });
    expect(PatchRequest).not.toHaveProperty("toJSON");
  });

  it("passes normalized and original requests, service package and abort signal to the RPC", async () => {
    const unary = jest.fn().mockResolvedValue({});
    const client: PatchService = new PatchServiceClientImpl({ unary });
    const request = { pascalName: "name", childList: [] };
    const signal = new AbortController().signal;
    await client.Update(request, undefined, { defaultZeroFields: ["itemCount", "itemId"] }, signal);

    expect(PatchServiceDesc.servicePackage).toBe("sjzy_regression");
    expect(unary).toHaveBeenCalledWith(
      PatchServiceUpdateDesc,
      expect.objectContaining({ itemCount: 0, itemId: "0", pascalName: "name", childList: [] }),
      { PascalName: "name", child_list: [] },
      undefined,
      signal,
    );
  });
});
