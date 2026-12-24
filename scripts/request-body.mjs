/**
 * The JSON body of a request to Studio; {} without one. A body over `limit`
 * bytes is refused by its declared size, before it is read: the browser then
 * gets the answer instead of a broken connection. One that declares no size is
 * refused while it arrives.
 */
export async function readBody(request, limit = 10_000) {
  const refuse = () => {
    throw new Error(
      `This is more than ${limit / 1000} KB, the most Studio saves at once. Edit the file itself instead.`,
    );
  };
  if (Number(request.headers["content-length"] ?? 0) > limit) refuse();
  // A chunk may end inside a character: the stream joins them.
  request.setEncoding("utf8");
  let text = "";
  let bytes = 0;
  for await (const chunk of request) {
    bytes += Buffer.byteLength(chunk);
    if (bytes > limit) refuse();
    text += chunk;
  }
  return text ? JSON.parse(text) : {};
}
