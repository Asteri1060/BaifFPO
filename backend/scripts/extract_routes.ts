import app from '../src/app';

interface RouteInfo {
  method: string;
  path: string;
}

function getRoutes(stack: any[], prefix = ''): RouteInfo[] {
  let routes: RouteInfo[] = [];

  stack.forEach((layer: any) => {
    if (layer.route) {
      const path = prefix + layer.route.path;
      const methods = Object.keys(layer.route.methods)
        .filter(method => layer.route.methods[method])
        .map(method => method.toUpperCase());
      
      methods.forEach(method => {
        routes.push({ method, path });
      });
    } else if (layer.name === 'router' && layer.handle && layer.handle.stack) {
      // It's a router middleware
      // We need to extract the path from the regex
      let path = '';
      if (layer.regexp) {
        // This is a naive way to get the path from the regexp
        // For simple paths like /api/v1/users, the regexp usually starts with that
        const match = layer.regexp.toString().match(/^\/\^\\(\/.*?)\\\//);
        if (match && match[1]) {
          path = match[1].replace(/\\\//g, '/');
        }
      }
      routes = routes.concat(getRoutes(layer.handle.stack, prefix + path));
    }
  });

  return routes;
}

const allRoutes = getRoutes(app._router.stack);
console.log(JSON.stringify(allRoutes, null, 2));
process.exit(0);
