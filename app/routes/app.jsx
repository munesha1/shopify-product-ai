import "@shopify/polaris/build/esm/styles.css";
import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";

import "@shopify/polaris/build/esm/styles.css"; // ✅ ADD THIS

export const loader = async ({ request }) => {
  await authenticate.admin(request);

  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

export default function App() {
  const { apiKey } = useLoaderData();

  return (
    <AppProvider embedded apiKey={apiKey}>
      {/* NAV */}
      <s-app-nav>
        <s-link href="/app">Home</s-link>
        <s-link href="/app/ai">AI Product Generator</s-link>
        {/* <s-link href="/app/ai_preview">AI Product Preview</s-link> */}
        <s-link href="/app/all-products">All Products</s-link>
      </s-app-nav>

      {/* ROUTES */}
      <Outlet />
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
