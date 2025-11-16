import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useInternetIdentity } from '../hooks/useInternetIdentity';
import { useGetCallerUserProfile, useSaveProfileToDB, useGenerateMetadata } from '../hooks/useQueries';
import { useWeb3 } from '../hooks/useWeb3';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Input } from '../components/ui/input';
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert';
import { toast } from 'sonner';
import { Loader2, Upload, Wallet, CheckCircle2, XCircle, Sparkles, AlertTriangle } from 'lucide-react';

export default function MyProfilePage() {
  const navigate = useNavigate();
  const { identity } = useInternetIdentity();
  const isAuthenticated = !!identity;

  const { data: userProfile, isLoading: profileLoading, isFetched } = useGetCallerUserProfile();
  const saveProfileMutation = useSaveProfileToDB();
  const generateMetadataMutation = useGenerateMetadata();
  const { isConnected, account, connectWallet, mintProfile } = useWeb3();

  const [bio, setBio] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [imageBase64, setImageBase64] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentStep, setCurrentStep] = useState<'idle' | 'saving' | 'generating' | 'minting'>('idle');
  const [mintStatus, setMintStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [txHash, setTxHash] = useState<string>('');

  useEffect(() => {
    if (!isAuthenticated) {
      navigate({ to: '/' });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    if (userProfile) {
      setBio(userProfile.bio);
      if (userProfile.imageUrl) {
        setImagePreview(userProfile.imageUrl);
      }
    }
  }, [userProfile, isFetched]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Image size must be less than 5MB');
        return;
      }
      
      setImageFile(file);
      
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        setImagePreview(dataUrl);
        setImageBase64(dataUrl);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleConnectWallet = async () => {
    try {
      await connectWallet();
      toast.success('Wallet connected successfully!');
    } catch (error: any) {
      toast.error(error.message || 'Failed to connect wallet');
    }
  };

  const handleMintProfile = async () => {
    try {
      setIsProcessing(true);
      setMintStatus('idle');
      setErrorMessage('');
      setTxHash('');

      // Validation
      if (!bio.trim()) {
        toast.error('Please enter a bio');
        setIsProcessing(false);
        return;
      }

      if (!imageBase64) {
        toast.error('Please upload an image');
        setIsProcessing(false);
        return;
      }

      if (!isConnected) {
        toast.error('Please connect your wallet first');
        setIsProcessing(false);
        return;
      }

      // Step 1: Save profile to ProfileDB with bio and base64 image
      setCurrentStep('saving');
      toast.info('Saving profile to ICP backend...');

      await saveProfileMutation.mutateAsync({
        bio: bio.trim(),
        imageBase64,
      });

      toast.success('Profile saved to ProfileDB!');

      // Step 2: Generate metadata JSON file and get URL
      setCurrentStep('generating');
      toast.info('Generating metadata file...');

      const metadataUrl = await generateMetadataMutation.mutateAsync();
      
      if (!metadataUrl) {
        throw new Error('Failed to generate metadata: No URL returned');
      }

      toast.success('Metadata file generated successfully!');

      // Step 3: Mint NFT on CAMP Network blockchain
      setCurrentStep('minting');
      toast.info('Minting your Profile NFT on CAMP Network...');

      const receipt = await mintProfile(metadataUrl);
      
      setMintStatus('success');
      setTxHash(receipt.transactionHash);
      toast.success('Your Profile NFT has been minted successfully!');

    } catch (error: any) {
      console.error('Error minting profile:', error);
      setMintStatus('error');
      
      let errorMsg = 'An error occurred while minting your profile';
      
      // Parse error messages
      if (error.message.includes('Backend returned JSON instead of URL')) {
        errorMsg = 'Backend Configuration Error: The generateMetadata function is not properly configured to store metadata in the assets canister. Please contact support.';
      } else if (error.message.includes('Invalid metadata URL format')) {
        errorMsg = 'Backend Error: The metadata URL format is invalid. Expected a public URL to the stored metadata file.';
      } else if (error.message.includes('Unauthorized')) {
        errorMsg = 'Authorization Error: You do not have permission to perform this action. Please ensure you are logged in.';
      } else if (error.message.includes('Profile not found')) {
        errorMsg = 'Profile Error: Your profile was not found. Please try saving your profile again.';
      } else if (error.message.includes('Actor not available')) {
        errorMsg = 'Connection Error: Unable to connect to the backend. Please refresh the page and try again.';
      } else if (error.message.includes('MetaMask')) {
        errorMsg = error.message;
      } else if (error.message.includes('rejected')) {
        errorMsg = 'Transaction was rejected. Please approve the transaction in MetaMask to continue.';
      } else if (error.message.includes('insufficient funds')) {
        errorMsg = 'Insufficient funds in your wallet to complete the transaction.';
      } else if (error.message.includes('network')) {
        errorMsg = 'Network error. Please check your connection and ensure you are on the correct network.';
      } else if (error.message) {
        errorMsg = error.message;
      }
      
      setErrorMessage(errorMsg);
      toast.error(errorMsg);
    } finally {
      setIsProcessing(false);
      setCurrentStep('idle');
    }
  };

  const handleRetry = () => {
    setMintStatus('idle');
    setErrorMessage('');
    setTxHash('');
  };

  if (!isAuthenticated) {
    return null;
  }

  if (profileLoading) {
    return (
      <div className="container py-12 flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading your profile...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-12">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2 bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
            My Profile
          </h1>
          <p className="text-muted-foreground">
            Create your profile and mint it as an NFT on CAMP Network
          </p>
        </div>

        {/* Important Notice */}
        <Alert className="mb-6 border-amber-500/50 bg-amber-500/10">
          <AlertTriangle className="h-4 w-4 text-amber-500" />
          <AlertTitle className="text-amber-500">Important</AlertTitle>
          <AlertDescription className="text-amber-500/90">
            Your profile data (bio and image) will be stored on the Internet Computer blockchain. 
            The metadata will be generated and stored in the ICP assets canister, and the resulting URL 
            will be used to mint your profile as an NFT on the CAMP Network.
          </AlertDescription>
        </Alert>

        {/* Wallet Connection Card */}
        <Card className="border-border/50 bg-card/50 backdrop-blur mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="h-5 w-5" />
              CAMP Network Wallet
            </CardTitle>
            <CardDescription>
              Connect your wallet to mint your profile as an NFT
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!isConnected ? (
              <Button onClick={handleConnectWallet} className="gap-2">
                <Wallet className="h-4 w-4" />
                Connect Wallet
              </Button>
            ) : (
              <Alert>
                <CheckCircle2 className="h-4 w-4" />
                <AlertDescription>
                  <div className="flex items-center justify-between">
                    <span>Wallet connected: {account?.slice(0, 6)}...{account?.slice(-4)}</span>
                  </div>
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        {/* Profile Form Card */}
        <Card className="border-border/50 bg-card/50 backdrop-blur">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5" />
              Profile Information
            </CardTitle>
            <CardDescription>
              Enter your bio and upload a profile picture to mint as an NFT
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="bio" className="text-base">Bio</Label>
              <Textarea
                id="bio"
                placeholder="Tell us about yourself..."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                rows={8}
                className="resize-none bg-background/50"
                disabled={isProcessing}
              />
              <p className="text-xs text-muted-foreground">
                Share your story, interests, or anything you'd like others to know about you.
              </p>
            </div>

            <div className="space-y-4">
              <Label htmlFor="image" className="text-base">Profile Picture</Label>
              
              {imagePreview && (
                <div className="flex justify-center">
                  <div className="relative w-48 h-48 rounded-full overflow-hidden border-4 border-primary/20 shadow-lg">
                    <img
                      src={imagePreview}
                      alt="Profile preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-4">
                <Input
                  id="image"
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="hidden"
                  disabled={isProcessing}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => document.getElementById('image')?.click()}
                  className="gap-2"
                  disabled={isProcessing}
                >
                  <Upload className="h-4 w-4" />
                  {imagePreview ? 'Change Image' : 'Upload Image'}
                </Button>
                {imageFile && (
                  <span className="text-sm text-muted-foreground">
                    {imageFile.name}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Upload a profile picture (max 5MB). The image will be converted to base64 and stored on ICP.
              </p>
            </div>

            {/* Progress Indicator */}
            {isProcessing && (
              <Alert className="border-primary/50 bg-primary/10">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <AlertTitle className="text-primary">Processing...</AlertTitle>
                <AlertDescription className="text-primary">
                  <div className="space-y-2 mt-2">
                    <div className="flex items-center gap-2">
                      {currentStep === 'saving' ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : currentStep === 'generating' || currentStep === 'minting' ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <div className="h-3 w-3 rounded-full border-2 border-primary/30" />
                      )}
                      <span className="text-sm">Step 1: Saving profile to ProfileDB (bio + base64 image)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {currentStep === 'generating' ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : currentStep === 'minting' ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <div className="h-3 w-3 rounded-full border-2 border-primary/30" />
                      )}
                      <span className="text-sm">Step 2: Generating metadata JSON and storing in assets canister</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {currentStep === 'minting' ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <div className="h-3 w-3 rounded-full border-2 border-primary/30" />
                      )}
                      <span className="text-sm">Step 3: Minting NFT on CAMP Network</span>
                    </div>
                  </div>
                </AlertDescription>
              </Alert>
            )}

            {/* Success Message */}
            {mintStatus === 'success' && (
              <Alert className="border-green-500/50 bg-green-500/10">
                <CheckCircle2 className="h-4 w-4 text-green-500" />
                <AlertTitle className="text-green-500">Success!</AlertTitle>
                <AlertDescription className="text-green-500">
                  <p className="mb-2">Your Profile NFT has been minted successfully!</p>
                  {txHash && (
                    <p className="text-xs font-mono break-all">
                      Transaction: {txHash}
                    </p>
                  )}
                </AlertDescription>
              </Alert>
            )}

            {/* Error Message */}
            {mintStatus === 'error' && (
              <Alert className="border-destructive/50 bg-destructive/10">
                <XCircle className="h-4 w-4 text-destructive" />
                <AlertTitle className="text-destructive">Minting Failed</AlertTitle>
                <AlertDescription className="text-destructive">
                  <p className="mb-3">{errorMessage}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRetry}
                    className="border-destructive/50 hover:bg-destructive/20"
                  >
                    Try Again
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            <div className="pt-4">
              <Button
                onClick={handleMintProfile}
                disabled={isProcessing || !bio.trim() || !imageBase64 || !isConnected}
                className="w-full gap-2"
                size="lg"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {currentStep === 'saving' && 'Saving to ProfileDB...'}
                    {currentStep === 'generating' && 'Generating Metadata...'}
                    {currentStep === 'minting' && 'Minting NFT...'}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Mint Profile NFT
                  </>
                )}
              </Button>
              {!isConnected && (
                <p className="text-xs text-muted-foreground text-center mt-2">
                  Connect your wallet to mint your profile NFT
                </p>
              )}
              {!imageBase64 && (
                <p className="text-xs text-muted-foreground text-center mt-2">
                  Upload an image to continue
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
