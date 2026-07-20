# RoomieSplit 2121 

RoomieSplit is a cross-platform mobile application designed to help roommates track and split shared household expenses. The application automates debt calculations and simplifies settlements directly between members.

## Overview
The application enables roommates to collaborate on household ledgers in real-time. By tracking individual expenses, it automatically calculates who owes whom and provides optimal payment transactions. The platform integrates with UPI payment protocols for seamless debt resolution, backed by biometric security features to protect user details.

## Features
* Tracks shared household expenses among roommates.
* Calculates optimal settlement paths to minimize the total number of transactions.
* Facilitates direct UPI payments through clipboard operations and application redirection.
* Secures financial ledger views using native biometric authentication.
* Syncs ledger updates instantly across devices using real-time database channels.
* Reminds debtors automatically through scheduled push notifications.

## Tech Stack
* Language: TypeScript
* Framework: React Native (Expo)
* Navigation: Expo Router
* Backend: Supabase
* Local Storage: AsyncStorage
* Authentication: Expo Local Authentication
* Notifications: Expo Notifications

## Getting Started

**Prerequisites**
* Node.js (v18 or higher)
* Expo Go app installed on an iOS or Android device

**Installation**
1. Clone the repository and navigate to the project directory.
2. Install dependencies:
   ```bash
   npm install
   ```

**Configuration**
Create a `.env` file in the root directory based on the `.env.example` file:
* EXPO_PUBLIC_SUPABASE_URL: The URL of your Supabase project instance.
* EXPO_PUBLIC_SUPABASE_ANON_KEY: The anonymous API key for your Supabase project instance.

**Running the Project**
Start the development server:
```bash
npm run start
```

## Usage
Users log in and set up their profile with a custom display name and UPI address. They can then create a new room to generate a six-character join code, or use an existing code to join a room. Once inside a room, members can log expenses, view the transaction history, and use the dashboard to settle outstanding debts directly via UPI.

## Project Structure
* app/ - Application screens and route layouts using Expo Router.
* assets/ - Fonts, static images, and application resources.
* components/ - Shared UI elements and functional components.
* constants/ - Color schemes and configuration constants.
* services/ - App context providers, database services, and notification managers.

## License
Distributed under the MIT License. See [LICENSE](file:///e:/PROJECTS_2026/RoomieSplit/LICENSE) for details.
