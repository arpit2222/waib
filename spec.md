# Provenance AI Application

## Overview
Provenance AI is a modern dark-mode web application that allows users to create and manage their profiles with bio information and image uploads. The application integrates with the CAMP Network blockchain for profile NFT minting and includes a chat interface with AI-powered profile matching capabilities.

## Authentication
- Use Internet Identity for user authentication
- Login/logout functionality
- Redirect authenticated users to "My Profile" page after login
- Protect "My Profile" and "Discover" pages - require authentication to access

## Pages and Navigation

### Home Page
- Display application title "Provenance AI"
- Show "Login" button for unauthenticated users
- Automatically redirect authenticated users to "My Profile" page

### Navigation Header
- Contains links to "Home", "My Profile", and "Discover"
- "My Profile" and "Discover" links only visible/accessible after authentication
- Present on all pages

### My Profile Page
- Profile form containing:
  - Large text area labeled "Bio" for user biography
  - Image upload button for profile picture
  - "Mint Profile" button to submit form data and mint NFT
- Image upload functionality:
  - Convert uploaded images to base64 format
  - Send base64 image data to backend via `saveProfileToDB` function
- When "Mint Profile" is clicked:
  1. Send bio text and base64 image data to backend via `saveProfileToDB` function
  2. Call backend `generateMetadata` function to create metadata JSON file
  3. Frontend calls CAMP Network smart contract at `0x324da0250e413dc21837a45d81166a97b0493ce0`
  4. Execute `mintProfile(_tokenURI)` function with the metadata file URL
  5. Display success message "Your Profile NFT has been minted!" upon transaction confirmation
- Load and display existing profile data from backend when page loads
- Blockchain integration:
  - Connect to CAMP Network using Web3 provider (MetaMask or CAMP SDK compatible)
  - Display comprehensive loading state during blockchain transaction with progress indicator
  - Show detailed success message with transaction hash when minting completes successfully
  - Display specific error messages for different failure scenarios (MetaMask connection issues, user rejection, network errors, transaction failures, missing metadata URL)
  - Enhanced error handling with retry options for failed transactions

### Discover Page
- Chat interface with AI-powered profile matching:
  - Vertically scrolling message display area that fills the remaining screen space above the input field
  - Messages displayed in chronological order with proper conversation styling
  - Text input field fixed at the bottom of the screen for message entry
  - Send button to submit messages
  - When user sends a message, trigger AI profile matching query via backend RAG function
  - Display AI response inline in chat feed immediately after user message
  - Show loading indicator while AI processes the query
  - Display error messages if AI query fails with user-friendly feedback
  - Responsive layout that adapts to different viewport sizes
  - Chat area automatically scrolls to show latest messages
  - Messages persist across page refreshes by loading from backend

## Backend Data Storage
- ProfileDB canister module (`ProfileDB.mo`) with persistent storage containing:
  - OrderedMap keyed by caller's Principal storing profile record `{ bio : Text; imageUrl : Text }`
  - CRUD methods for storing and retrieving profiles per authenticated user
- Store chat messages with:
  - Message content
  - Sender identity
  - Timestamp
- Associate profile data and messages with authenticated user identity
- Store uploaded images as persistent blobs in backend storage

## Backend Operations
- `saveProfileToDB(bio: Text, imageUrl: Text)` function that:
  1. Checks permissions for user role
  2. Converts base64 image data to persistent blob in storage
  3. Generates URL for the stored image blob
  4. Stores the caller's bio and generated image URL in ProfileDB OrderedMap mapped to their Principal
  5. Returns success confirmation with proper error handling and logging
- `getProfileFromDB(caller: Principal)` query function that:
  1. Retrieves the saved bio and image URL for the specified Principal from ProfileDB
  2. Returns the profile data if present
- `generateMetadata()` function that:
  1. Retrieves the caller's profile from ProfileDB using their Principal
  2. Builds JSON object: `{ "name": "Provenance AI Profile", "description": [bio], "image": [imageUrl] }`
  3. Stores this JSON in the ICP assets canister as `profile.json`
  4. Returns the public URL to the asset file for use as `_tokenURI`
  5. Includes proper error handling and logging for metadata generation failures
- Retrieve user profile data for page loads
- Save chat messages to persistent storage
- Retrieve chat message history
- Handle user authentication state
- RAG Pipeline Operations:
  - Implement RAG query function that:
    1. Retrieves all user bios and image URLs from ProfileDB
    2. Creates augmented prompt: "Context: Here are the available user profiles: [list of bios]. Query: [user message]. Based *only* on the context, which profile is the best match? Only return the bio of the best match."
    3. Sends HTTP POST request to NOSANA AI API endpoint `nos_FM7SGOHlJzKKuChrUM5gB04HUDF_gapi2Ys79spc2Sw` with JSON body containing the prompt
    4. Returns AI response text to frontend for display in chat interface

## Frontend Integration
- Update frontend hooks and queries to call `saveProfileToDB(bio, imageUrl)` with image URL data
- Ensure proper sequencing of minting workflow: `saveProfileToDB -> generateMetadata -> mintProfile via Web3`
- Handle success and error states for each step in the minting process with detailed error messages
- Web3 provider integration for CAMP Network connectivity
- Smart contract interaction with profile NFT minting using metadata file URL as `_tokenURI` parameter
- Comprehensive transaction state management (loading with progress, success with confirmation, detailed error handling)
- Enhanced user feedback system with specific error categorization including "Minting Failed: Missing Metadata URL"
- Proper handling of MetaMask connection states and user interactions
- Ensure smooth integration with existing frontend hooks `useSaveProfileToDB` and `useGenerateMetadata`

## Export Functionality
- Provide export/download option for complete application code
- Generate downloadable zip archive containing both frontend and backend code
- Accessible from project console interface

## Design Requirements
- Modern dark mode theme throughout application
- Clean, responsive design
- Modern UI elements and styling
- Chat interface with responsive layout that adapts to different screen sizes
- Fixed input field at bottom with scrollable message area above
- Loading indicators for AI processing states
- Error message display for failed AI queries
- English language content
