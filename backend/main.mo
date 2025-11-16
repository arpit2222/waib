import AccessControl "authorization/access-control";
import Principal "mo:base/Principal";
import OrderedMap "mo:base/OrderedMap";
import Debug "mo:base/Debug";
import Array "mo:base/Array";
import Storage "blob-storage/Storage";
import MixinStorage "blob-storage/Mixin";
import Int "mo:base/Int";
import Time "mo:base/Time";
import OutCall "http-outcalls/outcall";
import Text "mo:base/Text";

actor ProvenanceAI {
  let accessControlState = AccessControl.initState();
  let storage = Storage.new();
  include MixinStorage(storage);

  public type UserProfile = {
    bio : Text;
    imageUrl : Text;
  };

  type ChatMessage = {
    content : Text;
    sender : Principal;
    timestamp : Int;
  };

  type ProfileRecord = {
    bio : Text;
    imageUrl : Text;
  };

  transient let messageMap = OrderedMap.Make<Int>(Int.compare);
  var chatMessages = messageMap.empty<ChatMessage>();

  transient let principalMap = OrderedMap.Make<Principal>(Principal.compare);
  var userProfiles = principalMap.empty<UserProfile>();
  
  // ProfileDB storage integrated into main actor
  var profileDB = principalMap.empty<ProfileRecord>();

  public shared ({ caller }) func initializeAccessControl() : async () {
    AccessControl.initialize(accessControlState, caller);
  };

  public query ({ caller }) func getCallerUserRole() : async AccessControl.UserRole {
    AccessControl.getUserRole(accessControlState, caller);
  };

  public shared ({ caller }) func assignCallerUserRole(user : Principal, role : AccessControl.UserRole) : async () {
    AccessControl.assignRole(accessControlState, caller, user, role);
  };

  public query ({ caller }) func isCallerAdmin() : async Bool {
    AccessControl.isAdmin(accessControlState, caller);
  };

  public shared ({ caller }) func saveChatMessage(content : Text) : async () {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Debug.trap("Unauthorized: Only users can send messages");
    };
    let timestamp = Time.now();
    let message : ChatMessage = {
      content;
      sender = caller;
      timestamp;
    };
    chatMessages := messageMap.put(chatMessages, timestamp, message);
  };

  public query ({ caller }) func getChatMessages() : async [ChatMessage] {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Debug.trap("Unauthorized: Only users can view chat messages");
    };
    var messages : [ChatMessage] = [];
    for ((_, message) in messageMap.entries(chatMessages)) {
      messages := Array.append(messages, [message]);
    };
    messages;
  };

  public query func transform(input : OutCall.TransformationInput) : async OutCall.TransformationOutput {
    OutCall.transform(input);
  };

  public shared ({ caller }) func performRagQuery(message : Text) : async Text {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Debug.trap("Unauthorized: Only users can perform RAG queries");
    };

    var allBios : Text = "";
    var count : Nat = 0;

    // Retrieve all profiles from ProfileDB
    for ((principal, profile) in principalMap.entries(profileDB)) {
      if (count > 0) {
        allBios := allBios # ", ";
      };
      allBios := allBios # "Profile " # Int.toText(count + 1) # ": " # profile.bio;
      count := count + 1;
    };

    let augmentedPrompt = "Context: Here are the available user profiles: " # allBios # ". Query: " # message # ". Based *only* on the context, which profile is the best match? Only return the bio of the best match.";

    let nosanaApiUrl = "https://nosana.ai/api/nos_FM7SGOHlJzKKuChrUM5gB04HUDF_gapi2Ys79spc2Sw";
    let nosanaRequestBody = "{\"prompt\":\"" # augmentedPrompt # "\"}";

    let nosanaResponse = await OutCall.httpPostRequest(nosanaApiUrl, [], nosanaRequestBody, transform);

    nosanaResponse;
  };

  public query ({ caller }) func getCallerUserProfile() : async ?UserProfile {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Debug.trap("Unauthorized: Only users can save profiles");
    };
    principalMap.get(userProfiles, caller);
  };

  public shared ({ caller }) func saveCallerUserProfile(profile : UserProfile) : async () {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Debug.trap("Unauthorized: Only users can save profiles");
    };
    userProfiles := principalMap.put(userProfiles, caller, profile);
  };

  public query ({ caller }) func getUserProfile(user : Principal) : async ?UserProfile {
    if (caller != user and not AccessControl.isAdmin(accessControlState, caller)) {
      Debug.trap("Unauthorized: Can only view your own profile");
    };
    principalMap.get(userProfiles, user);
  };

  // ProfileDB functions integrated with proper authorization
  public shared ({ caller }) func saveProfileToDB(bio : Text, imageUrl : Text) : async () {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Debug.trap("Unauthorized: Only users can save profiles");
    };
    let profile : ProfileRecord = {
      bio;
      imageUrl;
    };
    profileDB := principalMap.put(profileDB, caller, profile);
  };

  public query ({ caller }) func getProfileFromDB(user : Principal) : async ?{ bio : Text; imageUrl : Text } {
    // Allow users to view their own profile, admins can view any profile
    if (caller != user and not AccessControl.isAdmin(accessControlState, caller)) {
      Debug.trap("Unauthorized: Can only view your own profile");
    };
    principalMap.get(profileDB, user);
  };

  public shared ({ caller }) func generateMetadata() : async Text {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Debug.trap("Unauthorized: Only users can generate metadata");
    };
    
    switch (principalMap.get(profileDB, caller)) {
      case (null) { 
        Debug.trap("Profile not found. Please save your profile first.") 
      };
      case (?profile) {
        let metadata = "{ \"name\": \"Provenance AI Profile\", \"description\": \"" # profile.bio # "\", \"image\": \"" # profile.imageUrl # "\" }";
        // In a real implementation, this would store the JSON in the assets canister
        // and return the public URL. For now, returning the JSON string.
        metadata;
      };
    };
  };
};
