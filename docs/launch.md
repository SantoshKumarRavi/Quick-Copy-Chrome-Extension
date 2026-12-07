# Quick Copy Vault launch guide

## Polar setup

1. Create an organization in Polar and complete review and payout onboarding. Set up a sandbox organization for testing separately.
2. In Catalog, create a $5 USD one-time product called **Quick Copy Vault Lifetime**. Add a License Keys benefit with no expiration, three activations, and customer deactivation enabled. Create a checkout link and note the organization and benefit IDs.
3. Configure the build locally using the public IDs and checkout URL. The extension does not use a merchant token. Keep the sandbox values separate from the live values.

```powershell
$env:QUICK_COPY_POLAR_ORG = '<organization UUID>'
$env:QUICK_COPY_POLAR_BENEFIT = '<license benefit UUID>'
$env:QUICK_COPY_POLAR_CHECKOUT = '<checkout URL>'
# Set this only for a sandbox build
$env:QUICK_COPY_POLAR_SANDBOX = '1'
npm run build
```

For live packaging, remove `QUICK_COPY_POLAR_SANDBOX` and use all three live values. A build with no Polar settings has a 50-item cap and hides checkout and activation. A partially configured build fails.

## Release

1. Test purchase, key retrieval, activation, validation after restart, offline access, and a provider-revoked key in the sandbox. Use the seller dashboard to resolve order or activation issues. Verify buyer-facing support, license recovery and refund terms before opening live checkout.
2. Build from the release commit with live Polar configuration. ZIP the **contents** of `dist` and attach it to the versioned GitHub release. Keep the extension's `manifest.json` at the ZIP root.
3. Add the live checkout link and confirmed refund terms to the pricing section of the product page. Check the downloadable package and checkout from a clean Chrome profile. Avoid advertising the paid tier until both work.
4. In TrustMRR, use **Add startup → Polar**, grant only the permissions required by the dashboard, and enter the public product URL. Verify live revenue against Polar after the first sale. One-time purchases are sales revenue and add $0 in subscription MRR.

## Support and refunds

Buyers can retrieve their key or manage activations from Polar's Customer Portal. For a refunded or charged-back order, confirm the corresponding Polar license grant is revoked or disable the license in the dashboard. A previously verified install may still use its remaining offline grace if it cannot contact Polar. Buyers can export their local data even after losing paid access.
