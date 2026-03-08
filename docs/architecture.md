# CivicFix Architecture Plan

## Overview
CivicFix is a mobile application built with React Native and Expo that allows citizens to report civic infrastructure issues. The backend leverages Supabase for PostgreSQL database, authentication, file storage, and realtime updates.

## Tech Stack
- **Frontend Build/Runtime:** Expo & React Native
- **Backend/BaaS:** Supabase
- **Language:** TypeScript
- **Navigation:** React Navigation (Expo Router)
- **Maps:** `react-native-maps`
- **Location API:** `expo-location`
- **Camera/Media:** `expo-image-picker`

## System Components

### 1. Supabase Backend
#### Database Tables
- **`profiles`**: User metadata linked to Supabase Auth (`id`, `full_name`, `avatar_url`, `is_admin`, `created_at`).
- **`issues`**: Core reports (`id`, `user_id`, `title`, `description`, `latitude`, `longitude`, `image_url`, `status`, `created_at`).
- **`issue_votes`**: Track upvotes (`issue_id`, `user_id`, `created_at`).
- **`issue_updates`**: Admin status logs (`id`, `issue_id`, `admin_id`, `old_status`, `new_status`, `comment`, `created_at`).

#### Storage
- **`issue-images` bucket**: Public bucket to store uploaded photos of civic issues.

#### Realtime
- Listen for new inserts on `issues` and `issue_updates` to live-update the map without refreshing.

### 2. Frontend Application
- **Auth Flow**: Login/Registration screens -> Supabase Session.
- **Main Tab Navigation**: 
  - **Map View**: Full-screen map rendering markers for issues. Tapping a marker opens a Bottom Sheet/Modal.
  - **Report**: Form with image picker/camera, location selector (current GPS or map pin), and text fields.
  - **Profile/Settings**: User profile details and their submitted issues.
- **Issue Details Modal**:
  - Displays image, description, current status, and a timeline of `issue_updates`.
  - Upvote button.

## Best Suited Agent Skills
Based on an analysis of the installed skills in the `.agent/skills` folder, the following skills will be fundamentally utilized for the CivicFix project:
1. **`react-native-architecture`** (`.agent/skills/antigravity-awesome-skills/skills/react-native-architecture`): For structuring the Expo app, implementing offline sync patterns, navigation, and native modules integration (maps/location).
2. **`supabase-automation`** (`.agent/skills/antigravity-awesome-skills/skills/supabase-automation`): For executing database queries, managing the Supabase project schemas, and configuring the storage buckets efficiently via Rube MCP.
3. **`expo-deployment`** (`.agent/skills/antigravity-awesome-skills/skills/expo-deployment`): (Later phase) For deploying the app using EAS Build and handling App Store OTA releases.
