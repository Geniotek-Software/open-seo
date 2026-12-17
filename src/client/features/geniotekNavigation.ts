export const navigationPages = {
  首页及一级导航: [
    "/",
    "/service",
    "/project",
    "/about",
    "/academy",
    "/partnership",
  ],
  Services: [
    "/service/pricing",
    "/service/product-sourcing",
    "/service/manufacturing-sourcing",
    "/service/product-launch",
    "/service/launch-scale-support",
    "/service/factory-audit",
  ],
  Resources: ["/hardware-guide"],
  Partnership: [
    "/partnership/design-studio",
    "/partnership/preferred-manufacturing-network",
  ],
};
export const navigationUrls = Object.values(navigationPages)
  .flat()
  .map((path) => "https://www.geniotekdev.com" + path);
