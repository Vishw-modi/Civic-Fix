# CivicFix Development Tasklist

## Phase 1: Project Setup & Backend
- [x] 1. Initialize Expo React Native project with TypeScript.
- [x] 2. Set up Supabase project and connect environment variables in the app.
- [x] 3. Create Supabase database schema (`profiles`, `issues`, `issue_votes`, `issue_updates`) using SQL.
- [x] 4. Set up Supabase Storage bucket (`issue-images`) and configure RLS (Row Level Security) policies.

## Phase 2: Authentication
- [x] 5. Implement Supabase email/password Authentication (Sign Up / Sign In screens).
- [x] 6. Build Auth context/provider to protect main app screens.

## Phase 3: Core Issue Reporting
- [x] 7. Integrate `expo-image-picker` for capturing or selecting photos.
- [x] 8. Integrate `expo-location` to get the user's current GPS coordinates.
- [x] 9. Build the "Report Issue" form UI.
- [x] 10. Implement upload logic: upload image to Supabase Storage, then insert record into `issues` table.

## Phase 4: Maps & Issue Browsing
- [x] 11. Integrate `react-native-maps` for the main dashboard view.
- [x] 12. Fetch `issues` from Supabase and render them as map markers.
- [x] 13. Create the Issue Details Modal/Sheet that opens when clicking a marker.
- [x] 14. Implement "Navigate to Issue" feature (open in Google/Apple Maps).

## Phase 5: Social & Admin Features
- [x] 15. Implement Issue Upvoting logic (toggle records in `issue_votes`).
- [x] 16. Build basic Admin interface to add records to `issue_updates` and modify issue `status`.
- [x] 17. Subscribe to Supabase Realtime for live UI updates on map markers and upvote counts.

## Phase 6: Polish & Deployment
- [x] 18. UI/UX styling polish and error handling.
- [x] 19. Configure Expo settings (app icon, splash screen).
- [x] 20. Build and deploy using EAS (Expo Application Services).
