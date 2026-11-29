const express = require('express');
const ServiceCategory = require('../models/ServiceCategory');

const router = express.Router();

const BASE_URL = process.env.CLIENT_URL || 'https://bdpaintpro.com';

const DISTRICTS = [
  'dhaka',
  'chattogram',
  'sylhet',
  'rajshahi',
  'khulna',
  'barishal',
  'rangpur',
  'mymensingh',
  'gazipur',
  'narayanganj',
  'cumilla',
  'bogura',
];

router.get('/sitemap.xml', async (req, res, next) => {
  try {
    const services = await ServiceCategory.find({ isActive: true })
      .select('code updatedAt')
      .lean();

    const staticUrls = ['', '/services', '/materials', '/warranty-verify', '/contract'];
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += '<urlset xmlns="http://sitemaps.org">\n';

    staticUrls.forEach((path) => {
      xml += `  <url><loc>${BASE_URL}${path}</loc><changefreq>daily</changefreq><priority>0.9</priority></url>\n`;
    });

    services.forEach((srv) => {
      const slug = String(srv.code || '').toLowerCase();
      xml += `  <url><loc>${BASE_URL}/services/${slug}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>\n`;
    });

    DISTRICTS.forEach((dist) => {
      xml += `  <url><loc>${BASE_URL}/location/${dist}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>\n`;
    });

    xml += '</urlset>';

    res.header('Content-Type', 'application/xml');
    return res.status(200).send(xml);
  } catch (error) {
    next(error);
  }
});

router.get('/robots.txt', (req, res) => {
  const content = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /superadmin',
    'Disallow: /dashboard',
    `Sitemap: ${BASE_URL}/api/seo/sitemap.xml`,
  ].join('\n');

  res.header('Content-Type', 'text/plain');
  return res.status(200).send(content);
});

// NEW: Dynamic llms.txt route for AI Search & LLM Indexing
router.get('/llms.txt', async (req, res, next) => {
  try {
    const services = await ServiceCategory.find({ isActive: true })
      .select('nameEn nameBn code labourRatePerSqft withMaterialRatePerSqft')
      .lean();

    const serviceLines = services.length
      ? services.map((srv) => {
          const slug = String(srv.code || '').toLowerCase();
          const name = srv.nameBn ? `${srv.nameEn} (${srv.nameBn})` : srv.nameEn;
          const pricing = `Labour: ৳${srv.labourRatePerSqft}/sqft | With Material: ৳${srv.withMaterialRatePerSqft}/sqft`;
          return `- [${name}](${BASE_URL}/services/${slug}): ${pricing}`;
        })
      : ['- [All Painting Services](${BASE_URL}/services): Dynamic per-Sqft painting & waterproofing rates'];

    const districtLinks = DISTRICTS.map((dist) => {
      const label = dist.charAt(0).toUpperCase() + dist.slice(1);
      return `[${label}](${BASE_URL}/location/${dist})`;
    }).join(', ');

    const llmsContent = [
      '# BD Paint Pro',
      '',
      '> Bangladesh’s enterprise home painting, waterproofing, and damp-repair platform connecting customers with NID-verified painting Mistris and verified paint merchants across all 64 districts.',
      '',
      '## Key Platform Features',
      '- **AI Multi-Modal Measurement:** Instant Sqft & damp/crack (Nona/Fatol) estimation from wall photos, videos, and 64-district Bangla regional voice notes.',
      '- **Milestone Escrow Protection:** Secure 30% / 40% / 30% milestone payments via bKash & Nagad with instant Mistri contact unlock upon 30% deposit.',
      '- **Direct Material Store:** Genuine paints (Berger, Asian Paints, Rainbow) sourced from verified local merchants with customer OTP memo approval.',
      '- **Digital Warranty:** 1 to 3-year QR-verifiable service warranty certificates.',
      '',
      '## Active Painting Services & Live Rates',
      ...serviceLines,
      '',
      '## Core Pages',
      `- [Home](${BASE_URL}/): Book verified painting Mistris and get instant Sqft estimates.`,
      `- [Service Catalog](${BASE_URL}/services): Browse active painting categories and live rates.`,
      `- [Material E-Commerce Store](${BASE_URL}/materials): Order genuine paints and supplies directly from verified merchants.`,
      `- [Verify Digital Warranty](${BASE_URL}/warranty-verify): Authenticate 1-3 year service warranty certificates via QR token.`,
      '',
      '## Major Service Locations (64 Districts Supported)',
      districtLinks,
    ].join('\n');

    res.header('Content-Type', 'text/plain; charset=utf-8');
    return res.status(200).send(llmsContent);
  } catch (error) {
    next(error);
  }
});

router.get('/meta/:district', async (req, res) => {
  const district = String(req.params.district || 'Bangladesh').trim();
  const formatted = district.charAt(0).toUpperCase() + district.slice(1).toLowerCase();

  return res.status(200).json({
    success: true,
    district: formatted,
    title: `Best House Painting & Waterproofing Mistri Service in ${formatted} | BD Paint Pro`,
    description: `Hire NID-verified painting Mistris in ${formatted} with transparent per-Sqft pricing, 30% escrow protection, and 1-3 year digital QR warranty.`,
  });
});

module.exports = router;
