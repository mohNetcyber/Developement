import { useEffect, useMemo, useState } from "react";
import { BrowserProvider, Contract, ethers } from "ethers";
import QRCode from "qrcode";
import registryArtifact from "../../artifacts/contracts/DiplomaRegistry.sol/DiplomaRegistry.json";
import deployment from "./deployment.json";

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

function shortAddress(address) {
  return address ? `${address.slice(0, 6)}...${address.slice(-4)}` : "";
}

async function hashFile(file) {
  const bytes = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return ethers.hexlify(new Uint8Array(digest));
}

function statusLabel(status) {
  if (status === 1n) return { text: "Valide", className: "valid", icon: "✓" };
  if (status === 2n) return { text: "Révoqué", className: "revoked", icon: "!" };
  if (status === 3n) return { text: "Document différent", className: "invalid", icon: "×" };
  return { text: "Diplôme introuvable", className: "invalid", icon: "×" };
}

export default function App() {
  const [activeTab, setActiveTab] = useState("verifier");
  const [account, setAccount] = useState("");
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [contract, setContract] = useState(null);
  const [readContract, setReadContract] = useState(null);
  const [isIssuer, setIsIssuer] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState(null);

  const [studentAddress, setStudentAddress] = useState("");
  const [issueFile, setIssueFile] = useState(null);
  const [metadataURI, setMetadataURI] = useState("");
  const [issuedId, setIssuedId] = useState("");
  const [revokeId, setRevokeId] = useState("");
  const [revokeReason, setRevokeReason] = useState("");
  const [issuerAddress, setIssuerAddress] = useState("");

  const [verifyFile, setVerifyFile] = useState(null);
  const [verifyId, setVerifyId] = useState("");
  const [verifyHash, setVerifyHash] = useState("");
  const [verifyResult, setVerifyResult] = useState(null);

  const [studentDiplomas, setStudentDiplomas] = useState([]);
  const [events, setEvents] = useState([]);
  const [qrDataUrl, setQrDataUrl] = useState("");

  const contractAddress = useMemo(
    () => import.meta.env.VITE_CONTRACT_ADDRESS || deployment?.address,
    []
  );

  useEffect(() => {
    const browserProvider = new ethers.JsonRpcProvider(
      import.meta.env.VITE_RPC_URL || "http://127.0.0.1:8545"
    );
    if (contractAddress) {
      setReadContract(new Contract(contractAddress, registryArtifact.abi, browserProvider));
    }
  }, [contractAddress]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("diplomaId");
    const hash = params.get("hash");
    if (id) setVerifyId(id);
    if (hash) setVerifyHash(hash);
  }, []);

  async function connectWallet() {
    if (!window.ethereum) {
      setNotice({ type: "error", text: "Installez MetaMask ou un autre portefeuille compatible." });
      return;
    }
    try {
      setBusy("Connexion...");
      if (!contractAddress) {
        throw new Error("Adresse du contrat absente. Déployez le contrat avant de connecter le portefeuille.");
      }

      const browserProvider = new BrowserProvider(window.ethereum);
      await browserProvider.send("eth_requestAccounts", []);
      const walletSigner = await browserProvider.getSigner();
      const address = await walletSigner.getAddress();

      if (!import.meta.env.VITE_CONTRACT_ADDRESS && deployment?.chainId) {
        const network = await browserProvider.getNetwork();
        if (network.chainId !== BigInt(deployment.chainId)) {
          throw new Error(
            `Mauvais réseau MetaMask : le contrat configuré attend la chaîne ${deployment.chainId}.`
          );
        }
      }

      const code = await browserProvider.getCode(contractAddress);
      if (code === "0x") {
        throw new Error(
          "Aucun contrat déployé à cette adresse sur ce réseau. Vérifiez Hardhat, puis redéployez le contrat."
        );
      }

      const walletContract = new Contract(contractAddress, registryArtifact.abi, walletSigner);
      const issuerRole = await walletContract.ISSUER_ROLE();
      const adminRole = await walletContract.DEFAULT_ADMIN_ROLE();

      const [issuer, admin] = await Promise.all([
        walletContract.hasRole(issuerRole, address),
        walletContract.hasRole(adminRole, address)
      ]);

      setProvider(browserProvider);
      setSigner(walletSigner);
      setAccount(address);
      setContract(walletContract);
      setIsIssuer(issuer);
      setIsAdmin(admin);
      setNotice({ type: "success", text: `Portefeuille connecté : ${shortAddress(address)}` });
    } catch (error) {
      setProvider(null);
      setSigner(null);
      setAccount("");
      setContract(null);
      setIsIssuer(false);
      setIsAdmin(false);

      const message = error.shortMessage || error.message;
      setNotice({
        type: "error",
        text: message.includes("could not decode result data")
          ? "Le contrat trouvé ne correspond pas à DiplomaRegistry. Vérifiez le réseau et redéployez le contrat si nécessaire."
          : message
      });
    } finally {
      setBusy("");
    }
  }

  async function issueDiploma(event) {
    event.preventDefault();
    if (!contract) return setNotice({ type: "error", text: "Connectez votre portefeuille." });
    if (!studentAddress || !issueFile) {
      return setNotice({ type: "error", text: "Adresse étudiant et fichier PDF requis." });
    }
    try {
      setBusy("Hachage et émission...");
      const hash = await hashFile(issueFile);
      const uri = metadataURI || "offchain://metadata";
      const network = await provider.getNetwork();
      const nonce = await contract.issuerNonces(account);
      const signature = await signer.signTypedData(
        {
          name: "DiplomaRegistry",
          version: "1",
          chainId: network.chainId,
          verifyingContract: contractAddress
        },
        {
          DiplomaCertificate: [
            { name: "student", type: "address" },
            { name: "issuer", type: "address" },
            { name: "diplomaHash", type: "bytes32" },
            { name: "metadataURIHash", type: "bytes32" },
            { name: "nonce", type: "uint256" }
          ]
        },
        {
          student: studentAddress,
          issuer: account,
          diplomaHash: hash,
          metadataURIHash: ethers.keccak256(ethers.toUtf8Bytes(uri)),
          nonce
        }
      );
      const tx = await contract.issueDiploma(studentAddress, hash, uri, signature);
      const receipt = await tx.wait();
      const issuedEvent = receipt.logs
        .map((log) => {
          try { return contract.interface.parseLog(log); } catch { return null; }
        })
        .find((item) => item && item.name === "Issued");

      const id = issuedEvent?.args?.diplomaId || "";
      setIssuedId(id);
      setNotice({ type: "success", text: `Diplôme signé et émis. Transaction : ${tx.hash.slice(0, 10)}...` });
    } catch (error) {
      setNotice({ type: "error", text: error.shortMessage || error.message });
    } finally {
      setBusy("");
    }
  }

  async function revokeDiploma(event) {
    event.preventDefault();
    if (!contract) return setNotice({ type: "error", text: "Connectez votre portefeuille." });
    try {
      setBusy("Révocation...");
      const tx = await contract.revokeDiploma(revokeId, revokeReason);
      await tx.wait();
      setNotice({ type: "success", text: "Diplôme révoqué avec succès." });
    } catch (error) {
      setNotice({ type: "error", text: error.shortMessage || error.message });
    } finally {
      setBusy("");
    }
  }

  async function addIssuer() {
    if (!contract) return setNotice({ type: "error", text: "Connectez votre portefeuille." });
    try {
      setBusy("Ajout de l'émetteur...");
      const tx = await contract.addIssuer(issuerAddress);
      await tx.wait();
      setNotice({ type: "success", text: "Émetteur autorisé." });
    } catch (error) {
      setNotice({ type: "error", text: error.shortMessage || error.message });
    } finally {
      setBusy("");
    }
  }

  async function removeIssuer() {
    if (!contract) return setNotice({ type: "error", text: "Connectez votre portefeuille." });
    try {
      setBusy("Retrait de l'émetteur...");
      const tx = await contract.removeIssuer(issuerAddress);
      await tx.wait();
      setNotice({ type: "success", text: "Émetteur retiré." });
    } catch (error) {
      setNotice({ type: "error", text: error.shortMessage || error.message });
    } finally {
      setBusy("");
    }
  }

  async function verifyDiploma(event) {
    event?.preventDefault();
    if (!readContract) return setNotice({ type: "error", text: "Contrat non configuré." });
    try {
      setBusy("Vérification...");
      let hash = verifyHash;
      if (verifyFile) hash = await hashFile(verifyFile);
      if (!verifyId) throw new Error("Identifiant du diplôme requis.");
      if (!hash) throw new Error("Fichier ou hash requis.");

      const result = await readContract.verify(verifyId, hash);
      setVerifyResult({
        status: result.status,
        issuer: result.issuer,
        issuedAt: new Date(Number(result.issuedAt) * 1000),
        hash
      });
    } catch (error) {
      setNotice({ type: "error", text: error.shortMessage || error.message });
    } finally {
      setBusy("");
    }
  }

  async function loadStudentDiplomas(address = account) {
    if (!readContract || !address) return;
    try {
      setBusy("Chargement...");
      const ids = await readContract.getStudentDiplomas(address);
      const records = await Promise.all(ids.map(async (id) => {
        const diploma = await readContract.getDiploma(id);
        return { id, ...diploma };
      }));
      setStudentDiplomas(records);
    } catch (error) {
      setNotice({ type: "error", text: error.shortMessage || error.message });
    } finally {
      setBusy("");
    }
  }

  async function loadEvents() {
    if (!readContract) return;
    try {
      setBusy("Chargement de l'historique...");
      const issued = await readContract.queryFilter(readContract.filters.Issued(), 0, "latest");
      const revoked = await readContract.queryFilter(readContract.filters.Revoked(), 0, "latest");
      const combined = [...issued, ...revoked]
        .sort((a, b) => (Number(b.blockNumber) - Number(a.blockNumber)));
      setEvents(combined);
    } catch (error) {
      setNotice({ type: "error", text: error.shortMessage || error.message });
    } finally {
      setBusy("");
    }
  }

  async function generateQr(diplomaId, diplomaHash) {
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("diplomaId", diplomaId);
    url.searchParams.set("hash", diplomaHash);
    setQrDataUrl(await QRCode.toDataURL(url.toString(), { width: 260, margin: 2 }));
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setActiveTab("verifier")}>
          <span className="brand-mark">DC</span>
          <span>DiplomaChain</span>
        </button>
        <nav className="tabs" aria-label="Sections">
          <button className={activeTab === "verifier" ? "active" : ""} onClick={() => setActiveTab("verifier")}>Vérifier</button>
          <button className={activeTab === "institution" ? "active" : ""} onClick={() => setActiveTab("institution")}>Institution</button>
          <button className={activeTab === "student" ? "active" : ""} onClick={() => setActiveTab("student")}>Étudiant</button>
          <button className={activeTab === "history" ? "active" : ""} onClick={() => { setActiveTab("history"); loadEvents(); }}>Historique</button>
        </nav>
        <button className="wallet-button" onClick={connectWallet} disabled={busy === "Connexion..."}>
          {account ? shortAddress(account) : "Connecter"}
        </button>
      </header>

      {notice && (
        <div className={`notice ${notice.type}`}>
          <span>{notice.text}</span>
          <button onClick={() => setNotice(null)} aria-label="Fermer">×</button>
        </div>
      )}

      <main>
        {activeTab === "verifier" && (
          <section className="hero">
            <div className="hero-copy">
              <p className="eyebrow">Vérification publique</p>
              <h1>Authentifiez un diplôme en quelques secondes.</h1>
              <p>Comparez localement le fichier PDF avec son empreinte SHA-256 enregistrée sur la blockchain.</p>
            </div>
            <form className="card verify-card" onSubmit={verifyDiploma}>
              <label>Identifiant du diplôme
                <input value={verifyId} onChange={(e) => setVerifyId(e.target.value)} placeholder="0x..." />
              </label>
              <label>Ou empreinte SHA-256
                <input value={verifyHash} onChange={(e) => setVerifyHash(e.target.value)} placeholder="0x..." />
              </label>
              <div className="divider"><span>OU</span></div>
              <label className="file-drop">
                <input type="file" accept="application/pdf" onChange={(e) => setVerifyFile(e.target.files?.[0] || null)} />
                <span className="upload-icon">PDF</span>
                <span>{verifyFile ? verifyFile.name : "Déposer le diplôme PDF"}</span>
                <small>{verifyFile ? `${(verifyFile.size / 1024).toFixed(1)} Ko` : "SHA-256 calculé dans votre navigateur"}</small>
              </label>
              <button className="primary" type="submit" disabled={busy === "Vérification..."}>
                {busy === "Vérification..." ? "Vérification..." : "Vérifier l'authenticité"}
              </button>
              {verifyResult && (
                <div className={`result ${statusLabel(verifyResult.status).className}`}>
                  <div className="result-icon">{statusLabel(verifyResult.status).icon}</div>
                  <div>
                    <strong>{statusLabel(verifyResult.status).text}</strong>
                    {verifyResult.status !== 0n && (
                      <p>Émetteur : {shortAddress(verifyResult.issuer)}<br />Émis le : {verifyResult.issuedAt.toLocaleString("fr-FR")}</p>
                    )}
                    <code>{verifyResult.hash}</code>
                  </div>
                </div>
              )}
            </form>
          </section>
        )}

        {activeTab === "institution" && (
          <section className="page">
            <div className="page-heading">
              <p className="eyebrow">Espace institution</p>
              <h1>Émettre ou gérer un diplôme</h1>
            </div>
            {!contractAddress ? (
              <div className="card empty">Déployez le contrat puis configurez VITE_CONTRACT_ADDRESS.</div>
            ) : (
              <div className="grid-two">
                <form className="card form-card" onSubmit={issueDiploma}>
                  <h2>Nouveau diplôme</h2>
                  <label>Adresse du titulaire
                    <input value={studentAddress} onChange={(e) => setStudentAddress(e.target.value)} placeholder="0x..." />
                  </label>
                  <label>Métadonnées / URI
                    <input value={metadataURI} onChange={(e) => setMetadataURI(e.target.value)} placeholder="ipfs://... ou https://..." />
                  </label>
                  <label className="file-drop">
                    <input type="file" accept="application/pdf" onChange={(e) => setIssueFile(e.target.files?.[0] || null)} />
                    <span className="upload-icon">PDF</span>
                    <span>{issueFile ? issueFile.name : "Choisir le diplôme PDF"}</span>
                  </label>
                  <button className="primary" type="submit" disabled={busy === "Hachage et émission..." || !isIssuer}>
                    {isIssuer ? "Signer et émettre" : "Rôle émetteur requis"}
                  </button>
                  {isIssuer && <small className="muted">MetaMask demandera une signature numérique, puis la confirmation de la transaction.</small>}
                  {issuedId && (
                    <div className="issued-id"><small>Identifiant créé</small><code>{issuedId}</code></div>
                  )}
                </form>
                <div className="stack">
                  <form className="card form-card" onSubmit={revokeDiploma}>
                    <h2>Révoquer</h2>
                    <label>Identifiant du diplôme
                      <input value={revokeId} onChange={(e) => setRevokeId(e.target.value)} placeholder="0x..." />
                    </label>
                    <label>Motif
                      <select value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)}>
                        <option value="">Choisir un motif</option>
                        <option value="erreur">Erreur de saisie</option>
                        <option value="fraude">Fraude</option>
                        <option value="plagiat">Plagiat</option>
                      </select>
                    </label>
                    <button className="danger" type="submit" disabled={!isIssuer}>Révoquer le diplôme</button>
                  </form>
                  {isAdmin && (
                    <div className="card form-card">
                      <h2>Gestion des émetteurs</h2>
                      <label>Adresse
                        <input value={issuerAddress} onChange={(e) => setIssuerAddress(e.target.value)} placeholder="0x..." />
                      </label>
                      <div className="button-row">
                        <button className="secondary" onClick={addIssuer}>Autoriser</button>
                        <button className="danger-outline" onClick={removeIssuer}>Retirer</button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === "student" && (
          <section className="page">
            <div className="page-heading">
              <p className="eyebrow">Espace étudiant</p>
              <h1>Mes diplômes</h1>
            </div>
            <div className="card form-card">
              <div className="button-row">
                <button className="primary" onClick={() => loadStudentDiplomas(account)}>
                  Charger mes diplômes
                </button>
                {account && <span className="muted">{shortAddress(account)}</span>}
              </div>
              {studentDiplomas.length === 0 ? (
                <div className="empty">Aucun diplôme chargé.</div>
              ) : (
                <div className="diploma-list">
                  {studentDiplomas.map((diploma) => (
                    <article className="diploma-item" key={diploma.id}>
                      <div>
                        <span className={`status-dot ${diploma.revoked ? "red" : "green"}`} />
                        <strong>{diploma.revoked ? "Révoqué" : "Valide"}</strong>
                        <small>ID : {shortAddress(diploma.id)}</small>
                        <small>Émetteur : {shortAddress(diploma.issuer)}</small>
                        <small>Signature institution : {diploma.signature && diploma.signature !== "0x" ? "enregistrée et vérifiée" : "absente"}</small>
                        {diploma.revoked && <small>Motif : {diploma.revocationReason}</small>}
                      </div>
                      <button className="secondary" onClick={() => generateQr(diploma.id, diploma.diplomaHash)}>
                        QR de vérification
                      </button>
                    </article>
                  ))}
                </div>
              )}
              {qrDataUrl && <div className="qr"><img src={qrDataUrl} alt="QR code de vérification" /></div>}
            </div>
          </section>
        )}

        {activeTab === "history" && (
          <section className="page">
            <div className="page-heading">
              <p className="eyebrow">Traçabilité</p>
              <h1>Historique blockchain</h1>
            </div>
            <div className="card">
              {events.length === 0 ? (
                <div className="empty">Aucun événement chargé. Sélectionnez l'onglet pour actualiser.</div>
              ) : (
                <div className="event-list">
                  {events.map((event, index) => (
                    <div className="event-row" key={`${event.transactionHash}-${index}`}>
                      <span className={`event-kind ${event.eventName === "Revoked" ? "danger" : ""}`}>
                        {event.eventName === "Revoked" ? "Révoqué" : "Émis"}
                      </span>
                      <code>{event.args.diplomaId}</code>
                      <small>Bloc #{event.blockNumber}</small>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
