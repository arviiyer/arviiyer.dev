// CloudFront Function (viewer request). Runs at the edge before the cache lookup.
// "${canonical_host}" is filled in by Terraform.

var CANONICAL = 'https://${canonical_host}';

function redirect(location) {
  return {
    statusCode: 301,
    statusDescription: 'Moved Permanently',
    headers: { location: { value: location } },
  };
}

function handler(event) {
  var request = event.request;
  var host = request.headers.host ? request.headers.host.value : '';
  var uri = request.uri;

  // Redirects always go to the fixed canonical host, never to a value taken
  // from the request, so a crafted path cannot send a visitor to another site.
  if (host !== '${canonical_host}') {
    return redirect(CANONICAL + uri);
  }

  // A folder URL: serve its index page from the bucket.
  if (uri.endsWith('/')) {
    request.uri = uri + 'index.html';
    return request;
  }

  // No file extension and no trailing slash, e.g. /about: add the slash.
  var lastSegment = uri.substring(uri.lastIndexOf('/') + 1);
  if (lastSegment.indexOf('.') === -1) {
    return redirect(CANONICAL + uri + '/');
  }

  // A real file such as /favicon.svg or /rss.xml.
  return request;
}
