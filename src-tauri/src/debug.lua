-- Tsukine debug API (alpha). Restart Tsukine after editing this file.
-- on_request(url, kind, host): return false to block the request.
-- kind: document, script, image, media, font, stylesheet, xhr, fetch, websocket, ping, other...
-- log(text) writes to debug.log.
local blocked = {
  -- "example.com",
}

function on_request(url, kind, host)
  for _, domain in ipairs(blocked) do
    if host == domain or host:sub(-(#domain + 1)) == "." .. domain then
      log("blocked " .. host)
      return false
    end
  end
  return true
end
