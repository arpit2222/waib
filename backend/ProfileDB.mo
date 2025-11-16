import Principal "mo:base/Principal";
import OrderedMap "mo:base/OrderedMap";
import Text "mo:base/Text";
import Debug "mo:base/Debug";

module {
  type Profile = {
    bio : Text;
    imageUrl : Text;
  };

  transient let profileMap = OrderedMap.Make<Principal>(Principal.compare);
  var profiles = profileMap.empty<Profile>();

  public shared func saveProfileToDB(caller : Principal, bio : Text, imageUrl : Text) : async () {
    let profile : Profile = {
      bio;
      imageUrl;
    };
    profiles := profileMap.put(profiles, caller, profile);
  };

  public query func getProfileFromDB(caller : Principal) : async ?Profile {
    profileMap.get(profiles, caller);
  };

  public shared func generateMetadata(caller : Principal) : async Text {
    switch (profileMap.get(profiles, caller)) {
      case (null) { Debug.trap("Profile not found") };
      case (?profile) {
        let metadata = "{ \"name\": \"Provenance AI Profile\", \"description\": \"" # profile.bio # "\", \"image\": \"" # profile.imageUrl # "\" }";
        metadata;
      };
    };
  };
};
