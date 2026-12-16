# Nourish food journal

Nourish is a mobile-friendly Next.js app for logging meals, tracking weight and steps, and asking questions about your food journal.

## Try it locally

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. With no environment variables, the app opens a local demo with sample data and simulated AI responses. Demo edits stay in the browser.

## Connect your account and AI

1. Create a Supabase project and run [supabase/schema.sql](supabase/schema.sql) once in its SQL Editor. It creates the tables, a private meal-photo bucket, per-user access policies, and an AI request counter.
2. Copy [.env.example](.env.example) to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the project’s Connect panel. Set `GROQ_API_KEY` using [GroqCloud](https://console.groq.com/keys). Use the Supabase publishable key in the browser and keep the Groq key server-side.
3. Add `http://localhost:3000` and your production HTTPS origin to the permitted authentication redirect URLs. Set the production origin as Site URL before inviting anyone. Sign up, verify the email if prompted, and complete the profile.
4. For phone access outside your computer, deploy to a Next.js host with the same environment variables. Production build and start commands are `npm run build` and `npm start`. Verify email delivery for your account before sharing the link.

Supabase covers database, login, and photo storage in one service. At the time of setup, the Free plan includes 1 GB of file storage and free projects can pause after about a week of low database activity. Paused projects can be restored from the Supabase dashboard. [Supabase pricing](https://supabase.com/pricing) · [Project pausing](https://supabase.com/kb/faqs/platform/free-project-pausing)

The default Qwen 3.8 27B model supports vision and local tool calling and is listed on Groq’s Free plan. Account limits can change. The app also caps each account at 20 AI actions per UTC day. A chat action can use up to three Groq calls for scope classification, answering, and reply review. [Vision](https://console.groq.com/docs/vision) · [Free plan limits](https://console.groq.com/docs/rate-limits)

## How entries and AI work

- Take a phone photo, upload an existing photo, or describe your meal. Nourish checks the photo for visible food before using any written context. Review what Groq identified, correct the name or portion if needed, and approve before saving. Text-only entries need a portion expressed in your own words, such as two vada pav or half a katori. Nourish adds 60 kcal to the high estimate, or 100 kcal when the range spans at least 150 kcal. You can also enter calories manually.
- Use the moon or sun button to switch between the sage light theme and the purple dark theme. Your browser remembers the choice.
- Enter steps and weight manually. The diary shows meals and photos by local date. Charts use logged days for averages and leave missing days blank.
- The Progress view shows the estimated calorie target and a rough timeline when the profile qualifies. These calculations use Mifflin–St Jeor with an activity factor, a modest estimated deficit, and minimum intake thresholds. The app leaves the target unset for situations such as pregnancy, breastfeeding, health considerations, certain age ranges, or a goal below the adult BMI threshold. Actual energy needs and weight change vary. [Mifflin–St Jeor](https://pubmed.ncbi.nlm.nih.gov/2305711/) · [CDC gradual weight loss guidance](https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html)
- Chat covers food, cooking, nutrition, diet, fitness, exercise, general health, medicines, and your journal. Individual diagnosis, dosing, and treatment decisions are referred to a clinician or pharmacist. Possible emergencies get a fixed urgent-care response. [MedlinePlus medication guidance](https://medlineplus.gov/ency/patientinstructions/000616.htm)
- The server classifies requests before loading journal data. It runs a bounded, read-only query under the authenticated account and checks model replies before saving or displaying them. Groq receives data for that answer and has no ability to run code, call arbitrary tools, or modify the journal. These controls limit the impact of prompt injection. Model-based classification and review can still make mistakes. [OWASP prompt injection prevention](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html)
- Chat keeps separate histories. Add context manually or enable automatic food-preference memory in Settings. Automatic memory only saves a supported preference stated in your own message. Review or remove individual memories from the chat’s Memory panel.
- Supabase stores photos privately and serves short-lived signed links. Food photos are sent to Groq only when you request an estimate. Chat uses limited conversation context, saved preferences for food and fitness questions, and relevant data when you ask about your journal. Health notes from onboarding are used to withhold automated targets and are kept out of the chat context. [Groq data handling](https://console.groq.com/docs/your-data)

Run `npm test` to verify the journal calculations, meal estimation, and chat guardrails.
