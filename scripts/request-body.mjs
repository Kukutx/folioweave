/**
 * The JSON body of a request to Studio; {} without one. A body over `limit`
 * bytes is refused by its declared size, before it is read: the browser then
 * gets the answer instead of a broken connection.
 */
export async function readBody(request, limit = 10_000) {
  if (Number(request.headers["content-length"] ?? 0) > limit)
    throw new Error(
      `This is more than ${limit / 1000} KB, the most Studio saves at once. Edit the file itself instead.`,
    );
  // A chunk may end inside a character: the stream joins them.
  request.setEncoding("utf8");
  let text = "";
  for await (const chunk of request) text += chunk;
  return text ? JSON.parse(text) : {};
}
