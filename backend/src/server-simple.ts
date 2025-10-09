import express from 'express';
import cors from 'cors';
import { parsePhoneNumber, CountryCode } from 'libphonenumber-js';
import axios from 'axios';

const app = express();
const PORT = 3000;

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

async function lookupWithIPQS(phoneNumber: string): Promise<any> {
  const apiKey = process.env.SECRET_IPQS_API_KEY;
  if (!apiKey) return null;

  try {
    const cleanNumber = phoneNumber.replace(/[^\d+]/g, '');
    const response = await axios.get(
      `https://ipqualityscore.com/api/json/phone/${apiKey}/${encodeURIComponent(cleanNumber)}`,
      { params: { strictness: 2, enhanced_line_check: 1 }, timeout: 5000 }
    );
    return response.data;
  } catch (error) {
    return null;
  }
}

app.post('/api/lookup', async (req, res) => {
  try {
    const { phoneNumber, countryCode } = req.body;
    if (!phoneNumber) {
      return res.status(400).json({ error: 'Phone number required' });
    }

    const defaultCountry = (countryCode || 'US') as CountryCode;
    let cleanNumber = phoneNumber;
    
    if (!phoneNumber.startsWith('+') && defaultCountry === 'US') {
      cleanNumber = '+1' + phoneNumber.replace(/\D/g, '');
    }

    let parsed;
    try {
      parsed = parsePhoneNumber(cleanNumber, defaultCountry);
    } catch (e) {}

    const ipqsData = await lookupWithIPQS(cleanNumber);

    const info = {
      valid: ipqsData?.valid ?? false,
      ownerName: ipqsData?.name !== 'N/A' ? ipqsData?.name : undefined,
      fraudScore: ipqsData?.fraud_score,
      risky: ipqsData?.risky,
      carrier: ipqsData?.carrier !== 'N/A' ? ipqsData?.carrier : 'Unknown',
      location: ipqsData ? [ipqsData.city, ipqsData.region, ipqsData.country].filter(v => v && v !== 'N/A').join(', ') : 'Unknown',
      type: ipqsData?.line_type?.toUpperCase() || 'UNKNOWN',
      active: ipqsData?.active,
      formatted: parsed ? {
        international: parsed.formatInternational(),
        national: parsed.formatNational(),
        e164: parsed.format('E.164'),
      } : { international: cleanNumber, national: cleanNumber, e164: cleanNumber },
    };

    res.json(info);
  } catch (error) {
    res.status(500).json({ error: 'Lookup failed' });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok',
    apiConfigured: !!process.env.SECRET_IPQS_API_KEY,
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
