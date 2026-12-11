import { _, str } from "ajv/dist/2020.js";

/**
 * `"uniqueBy": "id"` on an array: no two items share that property's value.
 * Profile blocks and extension options both use it, so the check is
 * generated as code that the standalone profile validator can carry.
 */
export const uniqueByKeyword = Object.freeze({
  keyword: "uniqueBy",
  type: "array",
  schemaType: "string",
  error: {
    message: ({ schema }) =>
      str`must not have two items with the same ${schema} (uniqueBy)`,
  },
  code(cxt) {
    const { data, schema } = cxt;
    cxt.fail(
      _`new Set(${data}.map((item) => item?.[${schema}])).size !== ${data}.length`,
    );
  },
});
